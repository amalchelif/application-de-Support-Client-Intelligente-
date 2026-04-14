import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, query } from "../_generated/server";

export type BillingPlan = "free" | "pro";
export type BillingStatus =
  | "not_started"
  | "incomplete"
  | "incomplete_expired"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "paused";

const PRO_STATUSES = new Set<BillingStatus>(["trialing", "active", "past_due"]);

function billingFallback() {
  return {
    plan: "free" as BillingPlan,
    status: "not_started" as BillingStatus,
    isPro: false,
    stripeCustomerId: null as string | null,
    stripeSubscriptionId: null as string | null,
    stripePriceId: null as string | null,
    currentPeriodEnd: null as number | null,
    cancelAtPeriodEnd: false,
    updatedAt: null as number | null,
  };
}

async function getAuthOrg(ctx: { auth: { getUserIdentity: () => Promise<any> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must be authenticated to access billing.",
    });
  }

  const organizationId = identity.orgId as string | undefined;
  if (!organizationId) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must belong to an organization to access billing.",
    });
  }

  return { organizationId };
}

export const getByOrganizationId = internalQuery({
  args: {
    organizationId: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("subscriptions")
      .withIndex("by_organizationId", (q) => q.eq("organizationId", args.organizationId))
      .first();
  },
});

export const getAccessByOrganizationId = internalQuery({
  args: {
    organizationId: v.string(),
  },
  handler: async (ctx, args) => {
    const subscription = await ctx.db
      .query("subscriptions")
      .withIndex("by_organizationId", (q) => q.eq("organizationId", args.organizationId))
      .first();

    const status = (subscription?.status as BillingStatus | undefined) ?? "not_started";
    const plan = (subscription?.plan as BillingPlan | undefined) ?? "free";
    const isPro = plan === "pro" && PRO_STATUSES.has(status);

    return {
      plan,
      status,
      isPro,
    };
  },
});

export const upsertByOrganizationId = internalMutation({
  args: {
    organizationId: v.string(),
    plan: v.union(v.literal("free"), v.literal("pro")),
    status: v.union(
      v.literal("not_started"),
      v.literal("incomplete"),
      v.literal("incomplete_expired"),
      v.literal("trialing"),
      v.literal("active"),
      v.literal("past_due"),
      v.literal("canceled"),
      v.literal("unpaid"),
      v.literal("paused"),
    ),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.optional(v.string()),
    stripePriceId: v.optional(v.string()),
    currentPeriodEnd: v.optional(v.number()),
    cancelAtPeriodEnd: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("subscriptions")
      .withIndex("by_organizationId", (q) => q.eq("organizationId", args.organizationId))
      .first();

    const payload = {
      organizationId: args.organizationId,
      plan: args.plan,
      status: args.status,
      stripeCustomerId: args.stripeCustomerId,
      stripeSubscriptionId: args.stripeSubscriptionId,
      stripePriceId: args.stripePriceId,
      currentPeriodEnd: args.currentPeriodEnd,
      cancelAtPeriodEnd: args.cancelAtPeriodEnd,
      updatedAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return existing._id;
    }

    return await ctx.db.insert("subscriptions", payload);
  },
});

export const getOne = query({
  args: {},
  handler: async (ctx) => {
    const { organizationId } = await getAuthOrg(ctx);
    const subscription = await ctx.db
      .query("subscriptions")
      .withIndex("by_organizationId", (q) => q.eq("organizationId", organizationId))
      .first();

    if (!subscription) {
      return billingFallback();
    }

    const isPro = subscription.plan === "pro" && PRO_STATUSES.has(subscription.status as BillingStatus);
    return {
      plan: subscription.plan,
      status: subscription.status,
      isPro,
      stripeCustomerId: subscription.stripeCustomerId ?? null,
      stripeSubscriptionId: subscription.stripeSubscriptionId ?? null,
      stripePriceId: subscription.stripePriceId ?? null,
      currentPeriodEnd: subscription.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd ?? false,
      updatedAt: subscription.updatedAt,
    };
  },
});
