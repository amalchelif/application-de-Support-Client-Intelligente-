import { ConvexError, v } from "convex/values";
import { internalMutation, query } from "../_generated/server";

async function getAuthOrg(ctx: { auth: { getUserIdentity: () => Promise<any> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must be authenticated to access social inbox.",
    });
  }

  const organizationId = identity.orgId as string | undefined;
  if (!organizationId) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must belong to an organization to access social inbox.",
    });
  }

  return { organizationId };
}

export const listForDashboard = query({
  args: {
    provider: v.union(v.literal("facebook"), v.literal("instagram")),
    channel: v.union(v.literal("message"), v.literal("comment")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { organizationId } = await getAuthOrg(ctx);
    const limit = Math.min(Math.max(args.limit ?? 150, 1), 500);

    return await ctx.db
      .query("socialInboxEvents")
      .withIndex("by_organizationId_and_provider_and_channel_receivedAt", (q) =>
        q.eq("organizationId", organizationId).eq("provider", args.provider).eq("channel", args.channel),
      )
      .order("desc")
      .take(limit);
  },
});

export const upsertEventInternal = internalMutation({
  args: {
    organizationId: v.string(),
    provider: v.union(v.literal("facebook"), v.literal("instagram")),
    channel: v.union(v.literal("message"), v.literal("comment")),
    direction: v.union(v.literal("incoming"), v.literal("outgoing")),
    externalEventId: v.string(),
    threadId: v.optional(v.string()),
    actorId: v.optional(v.string()),
    actorName: v.optional(v.string()),
    text: v.string(),
    createdAt: v.number(),
    metadata: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("socialInboxEvents")
      .withIndex("by_provider_and_externalEventId", (q) =>
        q.eq("provider", args.provider).eq("externalEventId", args.externalEventId),
      )
      .first();

    const payload = {
      organizationId: args.organizationId,
      provider: args.provider,
      channel: args.channel,
      direction: args.direction,
      externalEventId: args.externalEventId,
      threadId: args.threadId?.trim() || undefined,
      actorId: args.actorId?.trim() || undefined,
      actorName: args.actorName?.trim() || undefined,
      text: args.text.trim(),
      createdAt: args.createdAt,
      receivedAt: Date.now(),
      metadata: args.metadata?.trim() || undefined,
    } as const;

    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return existing._id;
    }

    return await ctx.db.insert("socialInboxEvents", payload);
  },
});
