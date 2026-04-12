"use node";

import Stripe from "stripe";
import { ConvexError, v } from "convex/values";
import { action } from "../_generated/server";
import { internal } from "../_generated/api";

type BillingPlan = "free" | "pro";
type BillingStatus =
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

function normalizeSubscriptionStatus(status: string): BillingStatus {
  if (
    status === "incomplete" ||
    status === "incomplete_expired" ||
    status === "trialing" ||
    status === "active" ||
    status === "past_due" ||
    status === "canceled" ||
    status === "unpaid" ||
    status === "paused"
  ) {
    return status;
  }

  return "not_started";
}

function statusToPlan(status: BillingStatus): BillingPlan {
  return PRO_STATUSES.has(status) ? "pro" : "free";
}

function assertStripeSecretKey(): string {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Missing STRIPE_SECRET_KEY. Configure it in backend env before using billing.",
    });
  }
  return secretKey;
}

function assertStripePriceId(): string {
  const priceId = process.env.STRIPE_PRICE_PRO_MONTHLY;
  if (!priceId) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Missing STRIPE_PRICE_PRO_MONTHLY. Create a Stripe Price in sandbox and configure it in backend env.",
    });
  }
  return priceId;
}

function createStripeClient() {
  return new Stripe(assertStripeSecretKey());
}

async function getAuthOrgAndEmail(ctx: { auth: { getUserIdentity: () => Promise<any> } }) {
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

  const email = (identity.email as string | undefined) ?? "";
  return { organizationId, email };
}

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

type BillingSnapshot = {
  plan: BillingPlan;
  status: BillingStatus;
  isPro: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  updatedAt: number | null;
};

async function applyStripeSubscriptionSnapshot(params: {
  ctx: any;
  organizationId: string;
  stripeCustomerId: string;
  subscription: any;
}): Promise<BillingSnapshot> {
  const { ctx, organizationId, stripeCustomerId, subscription } = params;

  const status = normalizeSubscriptionStatus(subscription.status);
  const plan = statusToPlan(status);
  const priceId = subscription.items?.data?.[0]?.price?.id;
  const periodEndSeconds =
    subscription.current_period_end ??
    subscription.currentPeriodEnd ??
    null;

  await ctx.runMutation((internal as any).private.billingStore.upsertByOrganizationId, {
    organizationId,
    plan,
    status,
    stripeCustomerId,
    stripeSubscriptionId: subscription.id,
    stripePriceId: priceId,
    currentPeriodEnd: periodEndSeconds ? periodEndSeconds * 1000 : undefined,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
  });

  return {
    plan,
    status,
    isPro: plan === "pro",
    stripeCustomerId,
    stripeSubscriptionId: subscription.id,
    stripePriceId: priceId ?? null,
    currentPeriodEnd: periodEndSeconds ? periodEndSeconds * 1000 : null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    updatedAt: Date.now(),
  };
}

export const createCheckoutSession = action({
  args: {
    successUrl: v.string(),
    cancelUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const { organizationId, email } = await getAuthOrgAndEmail(ctx);
    const stripe = createStripeClient();
    const priceId = assertStripePriceId();

    const existing = await ctx.runQuery((internal as any).private.billingStore.getByOrganizationId, {
      organizationId,
    });

    let stripeCustomerId = (existing?.stripeCustomerId as string | undefined) ?? undefined;
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: email || undefined,
        metadata: {
          organizationId,
        },
      });
      stripeCustomerId = customer.id;

      await ctx.runMutation((internal as any).private.billingStore.upsertByOrganizationId, {
        organizationId,
        plan: (existing?.plan as BillingPlan | undefined) ?? "free",
        status: (existing?.status as BillingStatus | undefined) ?? "not_started",
        stripeCustomerId,
        stripeSubscriptionId: existing?.stripeSubscriptionId,
        stripePriceId: existing?.stripePriceId,
        currentPeriodEnd: existing?.currentPeriodEnd,
        cancelAtPeriodEnd: existing?.cancelAtPeriodEnd,
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: stripeCustomerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: args.successUrl,
      cancel_url: args.cancelUrl,
      allow_promotion_codes: true,
      metadata: {
        organizationId,
      },
      subscription_data: {
        metadata: {
          organizationId,
        },
      },
    });

    if (!session.url) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Stripe checkout session did not return a URL.",
      });
    }

    return {
      url: session.url,
    };
  },
});

export const createPortalSession = action({
  args: {
    returnUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const { organizationId } = await getAuthOrgAndEmail(ctx);
    const stripe = createStripeClient();

    const existing = await ctx.runQuery((internal as any).private.billingStore.getByOrganizationId, {
      organizationId,
    });

    if (!existing?.stripeCustomerId) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "No Stripe customer found for this organization. Start a subscription first.",
      });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: existing.stripeCustomerId,
      return_url: args.returnUrl,
    });

    return {
      url: session.url,
    };
  },
});

export const refreshSubscription = action({
  args: {},
  handler: async (ctx): Promise<BillingSnapshot> => {
    const { organizationId } = await getAuthOrgAndEmail(ctx);
    const stripe = createStripeClient();

    const existing: any = await ctx.runQuery((internal as any).private.billingStore.getByOrganizationId, {
      organizationId,
    });

    if (!existing?.stripeCustomerId) {
      await ctx.runMutation((internal as any).private.billingStore.upsertByOrganizationId, {
        organizationId,
        plan: "free",
        status: "not_started",
      });
      return billingFallback();
    }

    const subscriptions = await stripe.subscriptions.list({
      customer: existing.stripeCustomerId,
      status: "all",
      limit: 10,
    });

    const latest = subscriptions.data
      .slice()
      .sort((a, b) => b.created - a.created)[0];

    if (!latest) {
      await ctx.runMutation((internal as any).private.billingStore.upsertByOrganizationId, {
        organizationId,
        plan: "free",
        status: "not_started",
        stripeCustomerId: existing.stripeCustomerId,
      });
      return {
        ...billingFallback(),
        stripeCustomerId: existing.stripeCustomerId,
      };
    }

    return await applyStripeSubscriptionSnapshot({
      ctx,
      organizationId,
      stripeCustomerId: existing.stripeCustomerId,
      subscription: latest,
    });
  },
});

export const finalizeCheckoutSession = action({
  args: {
    sessionId: v.string(),
  },
  handler: async (ctx, args): Promise<BillingSnapshot> => {
    const { organizationId } = await getAuthOrgAndEmail(ctx);
    const stripe = createStripeClient();

    const existing: any = await ctx.runQuery((internal as any).private.billingStore.getByOrganizationId, {
      organizationId,
    });

    const checkoutSession = await stripe.checkout.sessions.retrieve(args.sessionId, {
      expand: ["subscription", "customer"],
    });

    const stripeCustomerId =
      typeof checkoutSession.customer === "string"
        ? checkoutSession.customer
        : checkoutSession.customer?.id;

    if (!stripeCustomerId) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Checkout session has no customer.",
      });
    }

    if (existing?.stripeCustomerId && existing.stripeCustomerId !== stripeCustomerId) {
      throw new ConvexError({
        code: "UNAUTHORIZED",
        message: "Checkout session customer does not match organization billing customer.",
      });
    }

    if (!checkoutSession.subscription) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Checkout session has no subscription.",
      });
    }

    const subscription =
      typeof checkoutSession.subscription === "string"
        ? await stripe.subscriptions.retrieve(checkoutSession.subscription)
        : checkoutSession.subscription;

    return await applyStripeSubscriptionSnapshot({
      ctx,
      organizationId,
      stripeCustomerId,
      subscription,
    });
  },
});
