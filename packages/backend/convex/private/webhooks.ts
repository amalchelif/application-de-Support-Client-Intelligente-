import { internalMutation, internalQuery } from "../_generated/server";
import { v } from "convex/values";

export const findCatalogCredentialByPublicKey = internalQuery({
  args: {
    publicKey: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("integrationApiCredentials")
      .withIndex("by_publicKey", (q) => q.eq("publicKey", args.publicKey))
      .first();
  },
});

export const recordCatalogDelivery = internalMutation({
  args: {
    organizationId: v.string(),
    publicKey: v.string(),
    deliveryId: v.string(),
    signature: v.string(),
    timestamp: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_publicKey_and_deliveryId", (q) =>
        q.eq("publicKey", args.publicKey).eq("deliveryId", args.deliveryId),
      )
      .first();

    if (existing) {
      return {
        ok: false,
        replay: true,
      };
    }

    await ctx.db.insert("webhookDeliveries", {
      organizationId: args.organizationId,
      provider: "catalog",
      publicKey: args.publicKey,
      deliveryId: args.deliveryId,
      signature: args.signature,
      timestamp: args.timestamp,
      receivedAt: Date.now(),
    });

    return {
      ok: true,
      replay: false,
    };
  },
});

export const findSocialCredentialByProviderAndPublicKey = internalQuery({
  args: {
    provider: v.union(v.literal("facebook"), v.literal("instagram")),
    publicKey: v.string(),
  },
  handler: async (ctx, args) => {
    const credentials = await ctx.db
      .query("integrationApiCredentials")
      .withIndex("by_provider_and_publicKey", (q) =>
        q.eq("provider", args.provider).eq("publicKey", args.publicKey),
      )
      .collect();

    const credential = credentials.find((item) => item.enabled) ?? credentials[0];

    if (!credential || credential.provider !== args.provider) {
      return null;
    }

    return credential;
  },
});

export const listEnabledSocialCredentialsByProvider = internalQuery({
  args: {
    provider: v.union(v.literal("facebook"), v.literal("instagram")),
  },
  handler: async (ctx, args) => {
    const credentials = await ctx.db
      .query("integrationApiCredentials")
      .withIndex("by_provider_and_publicKey", (q) => q.eq("provider", args.provider))
      .collect();

    const enabled = credentials.filter((item) => item.provider === args.provider && item.enabled);
    const deduped = new Map<string, (typeof enabled)[number]>();

    for (const item of enabled) {
      const existing = deduped.get(item.publicKey);
      if (!existing || item.updatedAt > existing.updatedAt) {
        deduped.set(item.publicKey, item);
      }
    }

    return Array.from(deduped.values());
  },
});

export const findSocialConnectionByOrgAndProvider = internalQuery({
  args: {
    organizationId: v.string(),
    provider: v.union(v.literal("facebook"), v.literal("instagram")),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("integrationConnections")
      .withIndex("by_organizationId_and_provider", (q) =>
        q.eq("organizationId", args.organizationId).eq("provider", args.provider),
      )
      .first();
  },
});

export const hasSocialMessageDelivery = internalQuery({
  args: {
    provider: v.literal("facebook"),
    publicKey: v.string(),
    messageId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_publicKey_and_deliveryId", (q) =>
        q.eq("publicKey", args.publicKey).eq("deliveryId", args.messageId),
      )
      .first();

    if (!existing) {
      return false;
    }

    return existing.provider === args.provider;
  },
});

export const markSocialMessageDelivery = internalMutation({
  args: {
    organizationId: v.string(),
    provider: v.literal("facebook"),
    publicKey: v.string(),
    messageId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("webhookDeliveries")
      .withIndex("by_publicKey_and_deliveryId", (q) =>
        q.eq("publicKey", args.publicKey).eq("deliveryId", args.messageId),
      )
      .first();

    if (existing && existing.provider === args.provider) {
      return { inserted: false };
    }

    await ctx.db.insert("webhookDeliveries", {
      organizationId: args.organizationId,
      provider: args.provider,
      publicKey: args.publicKey,
      deliveryId: args.messageId,
      signature: "social_message",
      timestamp: Date.now(),
      receivedAt: Date.now(),
    });

    return { inserted: true };
  },
});
