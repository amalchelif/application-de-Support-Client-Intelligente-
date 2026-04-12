"use client";

import { useEffect, useMemo, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Crown, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@workspace/backend/_generated/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";

const statusLabelMap: Record<string, string> = {
  not_started: "Not started",
  incomplete: "Incomplete",
  incomplete_expired: "Incomplete (expired)",
  trialing: "Trialing",
  active: "Active",
  past_due: "Past due",
  canceled: "Canceled",
  unpaid: "Unpaid",
  paused: "Paused",
};

const Page = () => {
  const searchParams = useSearchParams();
  const checkoutResult = searchParams.get("checkout");
  const checkoutSessionId = searchParams.get("session_id");

  const billing = useQuery((api as any).private.billingStore.getOne, {}) as
    | {
        plan: "free" | "pro";
        status: string;
        isPro: boolean;
        stripeCustomerId: string | null;
        stripeSubscriptionId: string | null;
        currentPeriodEnd: number | null;
        cancelAtPeriodEnd: boolean;
      }
    | undefined;

  const createCheckoutSession = useAction((api as any).private.billing.createCheckoutSession);
  const createPortalSession = useAction((api as any).private.billing.createPortalSession);
  const refreshSubscription = useAction((api as any).private.billing.refreshSubscription);
  const finalizeCheckoutSession = useAction((api as any).private.billing.finalizeCheckoutSession);

  const [isCheckoutPending, setIsCheckoutPending] = useState(false);
  const [isPortalPending, setIsPortalPending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncingCheckout, setIsSyncingCheckout] = useState(false);
  const [isAutoSyncingRenewal, setIsAutoSyncingRenewal] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentPeriodEndText = useMemo(() => {
    if (!billing?.currentPeriodEnd) {
      return billing?.isPro ? "Not available yet" : "Not applicable";
    }

    const normalizedTimestamp =
      billing.currentPeriodEnd < 1_000_000_000_000
        ? billing.currentPeriodEnd * 1000
        : billing.currentPeriodEnd;

    const date = new Date(normalizedTimestamp);
    return Number.isNaN(date.getTime()) ? "Not available yet" : date.toLocaleDateString();
  }, [billing?.currentPeriodEnd]);

  const statusLabel = billing ? statusLabelMap[billing.status] ?? billing.status : "Loading...";
  const isPro = billing?.isPro ?? false;
  const planBadgeLabel = isPro ? "Pro" : "Free";
  const statusTone =
    billing?.status === "active" || billing?.status === "trialing"
      ? "text-emerald-700 dark:text-emerald-300"
      : billing?.status === "past_due" || billing?.status === "unpaid"
        ? "text-amber-700 dark:text-amber-300"
        : "text-muted-foreground";

  useEffect(() => {
    if (checkoutResult !== "success") return;

    let cancelled = false;

    const syncAfterCheckout = async () => {
      setIsSyncingCheckout(true);
      setErrorMessage(null);
      try {
        if (checkoutSessionId) {
          await finalizeCheckoutSession({ sessionId: checkoutSessionId });
        } else {
          await refreshSubscription({});
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Checkout succeeded but subscription sync failed. Click Refresh Status.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsSyncingCheckout(false);
        }
      }
    };

    void syncAfterCheckout();

    return () => {
      cancelled = true;
    };
  }, [checkoutResult, checkoutSessionId, finalizeCheckoutSession, refreshSubscription]);

  useEffect(() => {
    if (!billing) return;
    if (checkoutResult === "success") return;
    if (!billing.isPro) return;
    if (billing.currentPeriodEnd) return;
    if (!billing.stripeCustomerId) return;

    let cancelled = false;

    const syncMissingRenewalDate = async () => {
      setIsAutoSyncingRenewal(true);
      try {
        await refreshSubscription({});
      } catch {
        // Silent retry surface: user can still use manual Refresh Status action.
      } finally {
        if (!cancelled) {
          setIsAutoSyncingRenewal(false);
        }
      }
    };

    void syncMissingRenewalDate();

    return () => {
      cancelled = true;
    };
  }, [
    billing?.isPro,
    billing?.currentPeriodEnd,
    billing?.stripeCustomerId,
    checkoutResult,
    refreshSubscription,
  ]);

  const onUpgrade = async () => {
    setIsCheckoutPending(true);
    setErrorMessage(null);
    try {
      const origin = window.location.origin;
      const result = await createCheckoutSession({
        successUrl: `${origin}/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/billing?checkout=cancel`,
      });
      window.location.href = result.url;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to start checkout session.");
    } finally {
      setIsCheckoutPending(false);
    }
  };

  const onOpenPortal = async () => {
    setIsPortalPending(true);
    setErrorMessage(null);
    try {
      const origin = window.location.origin;
      const result = await createPortalSession({
        returnUrl: `${origin}/billing`,
      });
      window.location.href = result.url;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to open billing portal.");
    } finally {
      setIsPortalPending(false);
    }
  };

  const onRefreshStatus = async () => {
    setIsRefreshing(true);
    setErrorMessage(null);
    try {
      await refreshSubscription({});
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to refresh subscription status.");
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="relative overflow-hidden p-4 md:p-6">
      <div className="pointer-events-none absolute -top-20 right-0 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 left-0 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative space-y-6">
        <Card className="border-2 border-emerald-500/20 bg-linear-to-br from-emerald-500/10 via-background to-cyan-500/10">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-emerald-600 text-white hover:bg-emerald-700">Billing Center</Badge>
              <Badge variant="outline" className="border-cyan-500/40 text-cyan-700 dark:text-cyan-300">
                Stripe Connected
              </Badge>
            </div>
            <CardTitle className="font-serif text-3xl leading-tight md:text-4xl">Plans & Billing</CardTitle>
            <CardDescription className="max-w-3xl text-base">
              Simple subscription management for your organization.
              <span className="font-semibold text-foreground"> Upgrade</span>,
              <span className="font-semibold text-foreground"> manage</span>, and
              <span className="font-semibold text-foreground"> sync status</span> from one page.
            </CardDescription>
          </CardHeader>
        </Card>

        {checkoutResult === "success" ? (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            {isSyncingCheckout
              ? "Checkout completed. Syncing subscription status..."
              : "Checkout completed. Subscription status synced."}
          </div>
        ) : null}

        {checkoutResult === "cancel" ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Checkout canceled. No billing changes were applied.
          </div>
        ) : null}

        {errorMessage ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {errorMessage}
          </div>
        ) : null}

        <section className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Crown className="size-5 text-emerald-600" />
                Current Plan Overview
              </CardTitle>
              <CardDescription>Live subscription status for your organization.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Plan</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">{planBadgeLabel}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Status</p>
                  <p className={`mt-1 text-lg font-semibold ${statusTone}`}>{statusLabel}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Renewal Date</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">{currentPeriodEndText}</p>
                  {isAutoSyncingRenewal ? (
                    <p className="mt-1 text-xs text-muted-foreground">Syncing renewal date...</p>
                  ) : null}
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Cancel At Period End</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {billing?.cancelAtPeriodEnd ? "Yes" : "No"}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-foreground/90">
                {isPro
                  ? "Pro plan is active. You can manage your payment method, invoices, and subscription lifecycle in Stripe portal."
                  : "You are on Free plan. Upgrade to unlock premium features and advanced support capabilities."}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Sparkles className="size-5 text-cyan-600" />
                Quick Actions
              </CardTitle>
              <CardDescription>Everything billing-related in one place.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {isPro ? (
                <Button type="button" variant="secondary" disabled className="w-full justify-start">
                  <CheckCircle2 className="size-4" />
                  Pro Plan Active
                </Button>
              ) : (
                <Button type="button" onClick={onUpgrade} disabled={isCheckoutPending} className="w-full justify-start">
                  <Crown className="size-4" />
                  {isCheckoutPending ? "Opening Checkout..." : "Upgrade To Pro"}
                </Button>
              )}

              <Button type="button" variant="outline" onClick={onOpenPortal} disabled={isPortalPending} className="w-full justify-start">
                <ShieldCheck className="size-4" />
                {isPortalPending ? "Opening Portal..." : "Manage Billing"}
              </Button>

              <Button type="button" variant="secondary" onClick={onRefreshStatus} disabled={isRefreshing} className="w-full justify-start">
                <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />
                {isRefreshing ? "Refreshing..." : "Refresh Status"}
              </Button>
            </CardContent>
          </Card>
        </section>

        
      </div>
    </div>
  );
};

export default Page;

