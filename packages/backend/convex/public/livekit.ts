"use node";

import { ConvexError, v } from "convex/values";
import { action } from "../_generated/server";
import { api, internal } from "../_generated/api";
import { AccessToken } from "livekit-server-sdk";

export const createSession = action({
  args: {
    contactSessionId: v.id("contactSession"),
  },
  handler: async (ctx, args): Promise<{
    url: string;
    roomName: string;
    token: string;
    identity: string;
  }> => {
    const validation = await ctx.runMutation(api.public.contactSession.validate, {
      contactSessionId: args.contactSessionId,
    });

    if (!validation.valid) {
      throw new ConvexError({
        code: "UNAUTHORIZED",
        message: "Contact session expired or not found",
      });
    }

    const contactSession = await ctx.runQuery(internal.system.contactSession.getOne, {
      contactSessionId: args.contactSessionId,
    });

    if (!contactSession) {
      throw new ConvexError({
        code: "UNAUTHORIZED",
        message: "Contact session not found",
      });
    }

    const billingAccess = await ctx.runQuery((internal as any).private.billingStore.getAccessByOrganizationId, {
      organizationId: contactSession.organizationId,
    });

    if (!billingAccess?.isPro) {
      throw new ConvexError({
        code: "PAYWALLED",
        message: "Voice assistant is available on the Pro plan. Please ask your organization to upgrade.",
      });
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL;

    if (!apiKey || !apiSecret || !livekitUrl) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "LiveKit environment is not configured. Set LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_URL.",
      });
    }

    const roomName = `support-${args.contactSessionId}`;
    const identity = `contact-${args.contactSessionId}-${Date.now()}`;

    const token = new AccessToken(apiKey, apiSecret, {
      identity,
      ttl: "30m",
      name: "Widget Visitor",
      metadata: JSON.stringify({
        contactSessionId: args.contactSessionId,
      }),
    });

    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
    });

    return {
      url: livekitUrl,
      roomName,
      token: await token.toJwt(),
      identity,
    };
  },
});
