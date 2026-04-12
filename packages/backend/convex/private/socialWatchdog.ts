import { internalAction } from "../_generated/server";
import { api } from "../_generated/api";

const FACEBOOK_GRAPH_VERSION = "v22.0";

type FacebookConversationListPayload = {
  data?: Array<{
    participants?: { data?: Array<{ id?: string }> };
    messages?: { data?: Array<{ id?: string; from?: { id?: string }; message?: string }> };
  }>;
};

async function fetchLatestIncomingMessages(params: {
  pageAccessToken: string;
  pageId: string;
}): Promise<Array<{ recipientId: string; messageId: string; text: string }>> {
  const url = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/${params.pageId}/conversations`);
  url.searchParams.set("limit", "20");
  url.searchParams.set("fields", "participants,messages.limit(1){id,from,message}");
  url.searchParams.set("access_token", params.pageAccessToken);

  const response = await fetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Facebook watchdog poll failed: ${details}`);
  }

  const payload = (await response.json()) as FacebookConversationListPayload;
  const incoming: Array<{ recipientId: string; messageId: string; text: string }> = [];

  for (const conversation of payload.data ?? []) {
    const latest = conversation.messages?.data?.[0];
    const messageId = latest?.id?.trim();
    const senderId = latest?.from?.id?.trim();
    const text = latest?.message?.trim();

    if (!messageId || !senderId || !text) {
      continue;
    }

    if (senderId === params.pageId) {
      continue;
    }

    const participantIds = new Set((conversation.participants?.data ?? []).map((item) => item.id));
    if (!participantIds.has(params.pageId) || !participantIds.has(senderId)) {
      continue;
    }

    incoming.push({
      recipientId: senderId,
      messageId,
      text,
    });
  }

  return incoming;
}

export const pollFacebookWebhookGapFallback = internalAction({
  args: {},
  handler: async (ctx) => {
    const credentials = await ctx.runQuery(
      (api as any).private.webhooks.listEnabledSocialCredentialsByProvider,
      { provider: "facebook" },
    );

    let scannedPages = 0;
    let processed = 0;
    let skipped = 0;
    let errors = 0;

    for (const credential of credentials ?? []) {
      scannedPages += 1;

      try {
        const connection = await ctx.runQuery(
          (api as any).private.webhooks.findSocialConnectionByOrgAndProvider,
          {
            organizationId: credential.organizationId,
            provider: "facebook",
          },
        );

        const responseMode = connection?.responseMode ?? "both";
        const shouldHandleMessages = Boolean(connection?.enabled) && responseMode !== "comments";
        if (!shouldHandleMessages) {
          continue;
        }

        const latestIncoming = await fetchLatestIncomingMessages({
          pageId: credential.publicKey,
          pageAccessToken: credential.secretKey,
        });

        for (const message of latestIncoming.slice(0, 8)) {
          const alreadyProcessed = await ctx.runQuery(
            (api as any).private.webhooks.hasSocialMessageDelivery,
            {
              provider: "facebook",
              publicKey: credential.publicKey,
              messageId: message.messageId,
            },
          );

          if (alreadyProcessed) {
            skipped += 1;
            continue;
          }

          await ctx.runAction((api as any).public.socialWebhooks.processFacebookMessage, {
            organizationId: credential.organizationId,
            pageId: credential.publicKey,
            pageAccessToken: credential.secretKey,
            recipientId: message.recipientId,
            prompt: message.text,
            sourceMessageId: message.messageId,
            pollUntil: Date.now() + 10 * 60 * 1000,
            scheduleFollowUpPoll: true,
          });

          processed += 1;
        }
      } catch (error) {
        errors += 1;
        console.error("pollFacebookWebhookGapFallback failed", {
          pageId: credential.publicKey,
          error,
        });
      }
    }

    return {
      ok: true,
      scannedPages,
      processed,
      skipped,
      errors,
    };
  },
});
