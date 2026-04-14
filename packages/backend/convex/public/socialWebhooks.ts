import { action, httpAction } from "../_generated/server";
import { api } from "../_generated/api";
import { v } from "convex/values";

const FACEBOOK_GRAPH_VERSION = "v22.0";

function normalizeSignatureHeader(signatureHeader: string | null): string | null {
  if (!signatureHeader) return null;
  const trimmed = signatureHeader.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("sha256=")) {
    return trimmed.slice("sha256=".length).toLowerCase();
  }
  return trimmed.toLowerCase();
}

async function computeHmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signatureBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(signatureBuffer))
    .map((item) => item.toString(16).padStart(2, "0"))
    .join("");
}

type FacebookWebhookMessagingEvent = {
  sender?: { id?: string };
  recipient?: { id?: string };
  message?: { text?: string; is_echo?: boolean; mid?: string };
  postback?: { title?: string; payload?: string };
};

type FacebookWebhookCommentValue = {
  item?: string;
  verb?: string;
  message?: string;
  comment_id?: string;
  parent_id?: string;
  post_id?: string;
  created_time?: number;
  from?: { id?: string; name?: string };
};

type FacebookWebhookFeedChange = {
  field?: string;
  value?: FacebookWebhookCommentValue;
};

type FacebookWebhookEntry = {
  id?: string;
  messaging?: FacebookWebhookMessagingEvent[];
  standby?: FacebookWebhookMessagingEvent[];
  changes?: FacebookWebhookFeedChange[];
};

type FacebookWebhookPayload = {
  object?: string;
  entry?: FacebookWebhookEntry[];
};

type FacebookConversationListPayload = {
  data?: Array<{
    participants?: { data?: Array<{ id?: string }> };
    messages?: { data?: Array<{ id?: string; from?: { id?: string }; message?: string }> };
  }>;
};

function extractIncomingText(event: FacebookWebhookMessagingEvent): string {
  const text =
    event.message?.text?.trim() ||
    event.postback?.title?.trim() ||
    event.postback?.payload?.trim() ||
    "";
  return text;
}

function extractIncomingComment(change: FacebookWebhookFeedChange) {
  const value = change.value;
  if (!value) return null;
  if (change.field !== "feed") return null;
  if (value.item !== "comment") return null;
  if (value.verb && value.verb !== "add") return null;

  const prompt = value.message?.trim() || "";
  const commentId = value.comment_id?.trim() || "";
  if (!prompt || !commentId) {
    return null;
  }

  return {
    prompt,
    commentId,
    postId: value.post_id?.trim() || undefined,
    actorId: value.from?.id?.trim() || undefined,
    actorName: value.from?.name?.trim() || undefined,
    createdAt: typeof value.created_time === "number" ? value.created_time * 1000 : Date.now(),
  };
}

async function sendFacebookMessage(params: {
  pageAccessToken: string;
  recipientId: string;
  message: string;
}): Promise<string | undefined> {
  const sendUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/messages`);
  sendUrl.searchParams.set("access_token", params.pageAccessToken);

  const sendBody = JSON.stringify({
    recipient: { id: params.recipientId },
    messaging_type: "RESPONSE",
    message: { text: params.message.slice(0, 1800) },
  });

  const sendOnce = async () => {
    const response = await fetch(sendUrl.toString(), {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: sendBody,
    });

    if (response.ok) {
      const json = (await response.json().catch(() => null)) as { message_id?: string } | null;
      return {
        ok: true as const,
        details: "",
        messageId: json?.message_id?.trim() || undefined,
      };
    }

    const details = await response.text();
    return { ok: false as const, details, messageId: undefined };
  };

  const firstAttempt = await sendOnce();
  if (firstAttempt.ok) {
    return firstAttempt.messageId;
  }

  const lowerDetails = firstAttempt.details.toLowerCase();
  const needsThreadControl =
    lowerDetails.includes("thread control") ||
    lowerDetails.includes("secondary receiver") ||
    lowerDetails.includes("take_thread_control") ||
    lowerDetails.includes("cannot send messages to this user") ||
    lowerDetails.includes("not authorized to message this person");

  if (!needsThreadControl) {
    throw new Error(`Facebook send failed: ${firstAttempt.details}`);
  }

  const takeControlUrl = new URL(
    `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/take_thread_control`,
  );
  takeControlUrl.searchParams.set("access_token", params.pageAccessToken);

  const takeControlResponse = await fetch(takeControlUrl.toString(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      recipient: { id: params.recipientId },
      metadata: "Auto take thread control for AI auto-reply",
    }),
  });

  if (!takeControlResponse.ok) {
    const details = await takeControlResponse.text();
    throw new Error(
      `Facebook send failed and take_thread_control failed. send=${firstAttempt.details}; take=${details}`,
    );
  }

  const secondAttempt = await sendOnce();
  if (!secondAttempt.ok) {
    throw new Error(`Facebook send retry failed after take_thread_control: ${secondAttempt.details}`);
  }

  return secondAttempt.messageId;
}

async function sendFacebookCommentReply(params: {
  pageAccessToken: string;
  commentId: string;
  message: string;
}): Promise<string | undefined> {
  const replyUrl = new URL(
    `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/${params.commentId}/comments`,
  );
  replyUrl.searchParams.set("access_token", params.pageAccessToken);

  const response = await fetch(replyUrl.toString(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      message: params.message.slice(0, 1000),
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Facebook comment reply failed: ${details}`);
  }

  const json = (await response.json().catch(() => null)) as { id?: string } | null;
  return json?.id?.trim() || undefined;
}

async function fetchLatestIncomingMessageForRecipient(params: {
  pageAccessToken: string;
  pageId: string;
  recipientId: string;
}): Promise<{ messageId: string; text: string } | null> {
  const url = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/${params.pageId}/conversations`);
  url.searchParams.set("limit", "15");
  url.searchParams.set("fields", "participants,messages.limit(1){id,from,message}");
  url.searchParams.set("access_token", params.pageAccessToken);

  const response = await fetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Facebook poll conversations failed: ${details}`);
  }

  const payload = (await response.json()) as FacebookConversationListPayload;

  for (const conversation of payload.data ?? []) {
    const participantIds = new Set((conversation.participants?.data ?? []).map((item) => item.id));
    if (!participantIds.has(params.recipientId) || !participantIds.has(params.pageId)) {
      continue;
    }

    const latest = conversation.messages?.data?.[0];
    const messageId = latest?.id?.trim();
    const senderId = latest?.from?.id?.trim();
    const text = latest?.message?.trim();

    if (!messageId || !senderId || !text) {
      return null;
    }

    if (senderId !== params.recipientId) {
      return null;
    }

    return {
      messageId,
      text,
    };
  }

  return null;
}

export const pollFacebookRecipientMessages = action({
  args: {
    organizationId: v.string(),
    pageId: v.string(),
    pageAccessToken: v.string(),
    recipientId: v.string(),
    pollUntil: v.number(),
  },
  handler: async (ctx, args) => {
    if (Date.now() >= args.pollUntil) {
      return { ok: true, done: true };
    }

    try {
      const latest = await fetchLatestIncomingMessageForRecipient({
        pageAccessToken: args.pageAccessToken,
        pageId: args.pageId,
        recipientId: args.recipientId,
      });

      if (latest) {
        const alreadyProcessed = await ctx.runQuery(
          (api as any).private.webhooks.hasSocialMessageDelivery,
          {
            provider: "facebook",
            publicKey: args.pageId,
            messageId: latest.messageId,
          },
        );

        if (!alreadyProcessed) {
          await ctx.runAction((api as any).public.socialWebhooks.processFacebookMessage, {
            organizationId: args.organizationId,
            pageId: args.pageId,
            pageAccessToken: args.pageAccessToken,
            recipientId: args.recipientId,
            prompt: latest.text,
            sourceMessageId: latest.messageId,
            pollUntil: args.pollUntil,
            scheduleFollowUpPoll: false,
          });
        }
      }
    } catch (error) {
      console.error("pollFacebookRecipientMessages failed", error);
    }

    if (Date.now() + 5000 < args.pollUntil) {
      await ctx.scheduler.runAfter(5000, (api as any).public.socialWebhooks.pollFacebookRecipientMessages, {
        organizationId: args.organizationId,
        pageId: args.pageId,
        pageAccessToken: args.pageAccessToken,
        recipientId: args.recipientId,
        pollUntil: args.pollUntil,
      });
    }

    return { ok: true };
  },
});

export const processFacebookMessage = action({
  args: {
    organizationId: v.string(),
    pageId: v.string(),
    pageAccessToken: v.string(),
    recipientId: v.string(),
    prompt: v.string(),
    sourceMessageId: v.optional(v.string()),
    pollUntil: v.optional(v.number()),
    scheduleFollowUpPoll: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const sourceMessageId = args.sourceMessageId?.trim();

    if (sourceMessageId) {
      const alreadyProcessed = await ctx.runQuery(
        (api as any).private.webhooks.hasSocialMessageDelivery,
        {
          provider: "facebook",
          publicKey: args.pageId,
          messageId: sourceMessageId,
        },
      );

      if (alreadyProcessed) {
        return { ok: true, skipped: "already_processed" };
      }
    }

    const incomingExternalEventId = sourceMessageId
      ? `facebook_message_in_${sourceMessageId}`
      : `facebook_message_in_${args.pageId}_${args.recipientId}_${Date.now()}`;

    await ctx.runMutation((api as any).private.socialInbox.upsertEventInternal, {
      organizationId: args.organizationId,
      provider: "facebook",
      channel: "message",
      direction: "incoming",
      externalEventId: incomingExternalEventId,
      threadId: args.recipientId,
      actorId: args.recipientId,
      text: args.prompt,
      createdAt: Date.now(),
      metadata: JSON.stringify({
        source: "facebook_webhook",
        pageId: args.pageId,
        sourceMessageId,
      }),
    });

    let answer = "";
    try {
      const answerResult = await ctx.runAction((api as any).public.messages.answerForSocial, {
        organizationId: args.organizationId,
        prompt: args.prompt,
      });
      answer = answerResult?.answer?.trim() || "";
    } catch (error) {
      console.error("answerForSocial failed", error);
    }

    const fallback =
      "Thanks for your message. I am here to help. Can you share a bit more detail?";

    const finalMessage = answer || fallback;
    let outboundMessageId: string | undefined;

    try {
      outboundMessageId = await sendFacebookMessage({
        pageAccessToken: args.pageAccessToken,
        recipientId: args.recipientId,
        message: finalMessage,
      });
    } catch (error) {
      console.error("sendFacebookMessage failed", error);
      throw error;
    }

    await ctx.runMutation((api as any).private.socialInbox.upsertEventInternal, {
      organizationId: args.organizationId,
      provider: "facebook",
      channel: "message",
      direction: "outgoing",
      externalEventId:
        outboundMessageId?.trim()
          ? `facebook_message_out_${outboundMessageId.trim()}`
          : `facebook_message_out_${Date.now()}_${args.recipientId}`,
      threadId: args.recipientId,
      actorId: args.pageId,
      text: finalMessage,
      createdAt: Date.now(),
      metadata: JSON.stringify({
        source: "facebook_webhook",
        pageId: args.pageId,
        sourceMessageId,
      }),
    });

    if (sourceMessageId) {
      try {
        await ctx.runMutation((api as any).private.webhooks.markSocialMessageDelivery, {
          organizationId: args.organizationId,
          provider: "facebook",
          publicKey: args.pageId,
          messageId: sourceMessageId,
        });
      } catch (error) {
        console.error("markSocialMessageDelivery failed", error);
      }
    }

    const shouldSchedulePoll = args.scheduleFollowUpPoll !== false;
    const pollUntil = args.pollUntil ?? Date.now() + 10 * 60 * 1000;

    if (shouldSchedulePoll && Date.now() + 5000 < pollUntil) {
      await ctx.scheduler.runAfter(5000, (api as any).public.socialWebhooks.pollFacebookRecipientMessages, {
        organizationId: args.organizationId,
        pageId: args.pageId,
        pageAccessToken: args.pageAccessToken,
        recipientId: args.recipientId,
        pollUntil,
      });
    }

    return { ok: true };
  },
});

export const processFacebookComment = action({
  args: {
    organizationId: v.string(),
    pageId: v.string(),
    pageAccessToken: v.string(),
    commentId: v.string(),
    prompt: v.string(),
    sourceCommentId: v.string(),
    postId: v.optional(v.string()),
    actorId: v.optional(v.string()),
    actorName: v.optional(v.string()),
    createdAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const sourceCommentId = args.sourceCommentId.trim();
    const alreadyProcessed = await ctx.runQuery(
      (api as any).private.webhooks.hasSocialMessageDelivery,
      {
        provider: "facebook",
        publicKey: args.pageId,
        messageId: sourceCommentId,
      },
    );

    if (alreadyProcessed) {
      return { ok: true, skipped: "already_processed" };
    }

    await ctx.runMutation((api as any).private.socialInbox.upsertEventInternal, {
      organizationId: args.organizationId,
      provider: "facebook",
      channel: "comment",
      direction: "incoming",
      externalEventId: `facebook_comment_in_${sourceCommentId}`,
      threadId: args.postId?.trim() || args.commentId,
      actorId: args.actorId?.trim() || undefined,
      actorName: args.actorName?.trim() || undefined,
      text: args.prompt,
      createdAt: args.createdAt ?? Date.now(),
      metadata: JSON.stringify({
        source: "facebook_webhook",
        pageId: args.pageId,
        commentId: args.commentId,
        sourceCommentId,
      }),
    });

    let answer = "";
    try {
      const answerResult = await ctx.runAction((api as any).public.messages.answerForSocial, {
        organizationId: args.organizationId,
        prompt: args.prompt,
      });
      answer = answerResult?.answer?.trim() || "";
    } catch (error) {
      console.error("answerForSocial(comment) failed", error);
    }

    const fallback =
      "Thanks for your comment. We are reviewing this now and will help you right away.";
    const finalMessage = answer || fallback;

    let outboundCommentId: string | undefined;
    try {
      outboundCommentId = await sendFacebookCommentReply({
        pageAccessToken: args.pageAccessToken,
        commentId: args.commentId,
        message: finalMessage,
      });
    } catch (error) {
      console.error("sendFacebookCommentReply failed", error);
      throw error;
    }

    await ctx.runMutation((api as any).private.socialInbox.upsertEventInternal, {
      organizationId: args.organizationId,
      provider: "facebook",
      channel: "comment",
      direction: "outgoing",
      externalEventId:
        outboundCommentId?.trim()
          ? `facebook_comment_out_${outboundCommentId.trim()}`
          : `facebook_comment_out_${Date.now()}_${args.commentId}`,
      threadId: args.postId?.trim() || args.commentId,
      actorId: args.pageId,
      text: finalMessage,
      createdAt: Date.now(),
      metadata: JSON.stringify({
        source: "facebook_webhook",
        pageId: args.pageId,
        commentId: args.commentId,
        sourceCommentId,
      }),
    });

    try {
      await ctx.runMutation((api as any).private.webhooks.markSocialMessageDelivery, {
        organizationId: args.organizationId,
        provider: "facebook",
        publicKey: args.pageId,
        messageId: sourceCommentId,
      });
    } catch (error) {
      console.error("markSocialMessageDelivery(comment) failed", error);
    }

    return { ok: true };
  },
});

export const facebook = httpAction(async (ctx, request) => {
  const verifyToken = process.env.FACEBOOK_WEBHOOK_VERIFY_TOKEN?.trim();

  if (request.method === "GET") {
    const url = new URL(request.url);
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge") ?? "";

    if (!verifyToken) {
      return new Response("Missing FACEBOOK_WEBHOOK_VERIFY_TOKEN", { status: 500 });
    }

    if (mode === "subscribe" && token === verifyToken) {
      return new Response(challenge, { status: 200 });
    }

    return new Response("Forbidden", { status: 403 });
  }

  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const appSecret = process.env.FACEBOOK_APP_SECRET?.trim();
  const signatureHeader = normalizeSignatureHeader(request.headers.get("x-hub-signature-256"));

  if (!appSecret || !signatureHeader) {
    return new Response("Missing signature configuration", { status: 401 });
  }

  const rawBody = await request.text();
  const expectedSignature = await computeHmacSha256Hex(appSecret, rawBody);
  if (expectedSignature !== signatureHeader) {
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: FacebookWebhookPayload;
  try {
    payload = rawBody ? (JSON.parse(rawBody) as FacebookWebhookPayload) : {};
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  if (payload.object !== "page") {
    return Response.json({ ok: true, ignored: true, reason: "unsupported_object" });
  }

  let received = 0;
  let queued = 0;

  for (const entry of payload.entry ?? []) {
    const pageId = entry.id?.trim();
    if (!pageId) continue;

    const credential = await ctx.runQuery((api as any).private.webhooks.findSocialCredentialByProviderAndPublicKey, {
      provider: "facebook",
      publicKey: pageId,
    });

    if (!credential || !credential.enabled) {
      continue;
    }

    const connection = await ctx.runQuery((api as any).private.webhooks.findSocialConnectionByOrgAndProvider, {
      organizationId: credential.organizationId,
      provider: "facebook",
    });

    const responseMode = connection?.responseMode ?? "both";
    const allowMessages = responseMode !== "comments";
    const allowComments = responseMode !== "messages";

    const events = [...(entry.messaging ?? []), ...(entry.standby ?? [])];

    if (allowMessages) {
      for (const event of events) {
        const senderId = event.sender?.id?.trim();
        if (!senderId) continue;
        if (event.message?.is_echo) continue;
        if (event.recipient?.id && event.recipient.id === senderId) continue;

        const prompt = extractIncomingText(event);
        if (!prompt) continue;

        received += 1;

        const sourceMessageId = event.message?.mid?.trim();
        const pollUntil = Date.now() + 10 * 60 * 1000;

        await ctx.scheduler.runAfter(0, (api as any).public.socialWebhooks.processFacebookMessage, {
          organizationId: credential.organizationId,
          pageId,
          pageAccessToken: credential.secretKey,
          recipientId: senderId,
          prompt,
          sourceMessageId,
          pollUntil,
          scheduleFollowUpPoll: true,
        });
        queued += 1;
      }
    }

    if (allowComments) {
      for (const change of entry.changes ?? []) {
        const comment = extractIncomingComment(change);
        if (!comment) continue;

        received += 1;

        await ctx.scheduler.runAfter(0, (api as any).public.socialWebhooks.processFacebookComment, {
          organizationId: credential.organizationId,
          pageId,
          pageAccessToken: credential.secretKey,
          commentId: comment.commentId,
          prompt: comment.prompt,
          sourceCommentId: comment.commentId,
          postId: comment.postId,
          actorId: comment.actorId,
          actorName: comment.actorName,
          createdAt: comment.createdAt,
        });

        queued += 1;
      }
    }
  }

  return Response.json({ ok: true, received, queued });
});
