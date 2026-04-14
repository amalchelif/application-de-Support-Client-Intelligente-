"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "convex/react";
import {
  ArrowRightIcon,
  BookOpenIcon,
  BotIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  Clock3Icon,
  CreditCardIcon,
  MessageSquareIcon,
  SparklesIcon,
  ZapIcon,
} from "lucide-react";
import { api } from "@workspace/backend/_generated/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Progress } from "@workspace/ui/components/progress";

type DashboardOverview = {
  conversations: {
    total: number;
    unresolved: number;
    escalated: number;
    resolved: number;
  };
  knowledgeBase: {
    totalFiles: number;
    readyFiles: number;
    pendingFiles: number;
    replacedFiles: number;
  };
  integrations: {
    connected: number;
    total: number;
    socialConnected: number;
  };
  contacts: {
    activeSessions: number;
    totalSessions: number;
  };
  billing: {
    plan: "free" | "pro";
    status: string;
    isPro: boolean;
  };
  recentConversations: {
    id: string;
    status: "unresolved" | "escalated" | "resolved";
    createdAt: number;
    contactName: string;
    contactEmail: string;
  }[];
  trends: {
    key: string;
    label: string;
    conversations: number;
    resolved: number;
    escalated: number;
    uploads: number;
  }[];
};

const statusBadgeClass: Record<"unresolved" | "escalated" | "resolved", string> = {
  unresolved: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
  escalated: "bg-red-500/20 text-red-700 dark:text-red-300",
  resolved: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
};

const statusLabel: Record<"unresolved" | "escalated" | "resolved", string> = {
  unresolved: "Unresolved",
  escalated: "Escalated",
  resolved: "Resolved",
};

export default function Page() {
  const overview = useQuery((api as any).private.dashboard.getOverview, {}) as
    | DashboardOverview
    | undefined;

  const analytics = useMemo(() => {
    if (!overview) {
      return {
        resolutionRate: 0,
        unresolvedRate: 0,
        escalatedRate: 0,
        fileReadinessRate: 0,
        integrationCoverage: 0,
        peakConversationDay: "-",
      };
    }

    const convTotal = Math.max(overview.conversations.total, 1);
    const fileTotal = Math.max(overview.knowledgeBase.totalFiles, 1);
    const integrationTotal = Math.max(overview.integrations.total, 1);

    const peakDay =
      overview.trends.slice().sort((a, b) => b.conversations - a.conversations)[0]?.label ?? "-";

    return {
      resolutionRate: Math.round((overview.conversations.resolved / convTotal) * 100),
      unresolvedRate: Math.round((overview.conversations.unresolved / convTotal) * 100),
      escalatedRate: Math.round((overview.conversations.escalated / convTotal) * 100),
      fileReadinessRate: Math.round((overview.knowledgeBase.readyFiles / fileTotal) * 100),
      integrationCoverage: Math.round((overview.integrations.connected / integrationTotal) * 100),
      peakConversationDay: peakDay,
    };
  }, [overview]);

  const trendMax = useMemo(
    () => Math.max(...(overview?.trends ?? []).map((item) => item.conversations), 1),
    [overview?.trends],
  );

  const uploadTrendMax = useMemo(
    () => Math.max(...(overview?.trends ?? []).map((item) => item.uploads), 1),
    [overview?.trends],
  );

  if (!overview) {
    return (
      <div className="p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Loading dashboard...</CardTitle>
            <CardDescription>Preparing organization analytics.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden p-4 md:p-6">
      <div className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-0 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative space-y-6">
        <Card className="border-2 border-cyan-500/20 bg-linear-to-br from-cyan-500/10 via-background to-emerald-500/10">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-cyan-600 text-white hover:bg-cyan-700">App Dashboard</Badge>
              <Badge variant="outline">Real-time organization analytics</Badge>
            </div>
            <CardTitle className="font-serif text-3xl md:text-4xl">Performance Overview</CardTitle>
            <CardDescription className="max-w-3xl text-base">
              Track conversations, knowledge readiness, integrations, and billing health from one modern control center.
            </CardDescription>
          </CardHeader>
        </Card>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Conversations</CardDescription>
              <CardTitle className="text-3xl">{overview.conversations.total}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <MessageSquareIcon className="size-4 text-cyan-600" />
                Unresolved {overview.conversations.unresolved} | Resolved {overview.conversations.resolved}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Resolution Rate</CardDescription>
              <CardTitle className="text-3xl">{analytics.resolutionRate}%</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Progress value={analytics.resolutionRate} />
              <p className="text-xs text-muted-foreground">Resolved conversations ratio</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Knowledge Readiness</CardDescription>
              <CardTitle className="text-3xl">{analytics.fileReadinessRate}%</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Progress value={analytics.fileReadinessRate} />
              <p className="text-xs text-muted-foreground">
                {overview.knowledgeBase.readyFiles} ready / {overview.knowledgeBase.totalFiles} files
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Plan</CardDescription>
              <CardTitle className="text-3xl">{overview.billing.plan === "pro" ? "Pro" : "Free"}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <CreditCardIcon className="size-4 text-emerald-600" />
                Status: {overview.billing.status}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <ZapIcon className="size-5 text-cyan-600" />
                Conversation Health
              </CardTitle>
              <CardDescription>Distribution of support pipeline status.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><CircleAlertIcon className="size-4 text-amber-600" />Unresolved</span>
                  <span>{overview.conversations.unresolved} ({analytics.unresolvedRate}%)</span>
                </div>
                <Progress value={analytics.unresolvedRate} className="bg-amber-500/20" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><BotIcon className="size-4 text-red-600" />Escalated</span>
                  <span>{overview.conversations.escalated} ({analytics.escalatedRate}%)</span>
                </div>
                <Progress value={analytics.escalatedRate} className="bg-red-500/20" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><CircleCheckIcon className="size-4 text-emerald-600" />Resolved</span>
                  <span>{overview.conversations.resolved} ({analytics.resolutionRate}%)</span>
                </div>
                <Progress value={analytics.resolutionRate} className="bg-emerald-500/20" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <SparklesIcon className="size-5 text-cyan-600" />
                App Health
              </CardTitle>
              <CardDescription>Knowledge base and integration readiness.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-muted-foreground">Integration coverage</p>
                <div className="mt-1 flex items-center justify-between">
                  <p className="font-semibold">{analytics.integrationCoverage}%</p>
                  <p className="text-xs text-muted-foreground">
                    {overview.integrations.connected}/{overview.integrations.total}
                  </p>
                </div>
                <Progress value={analytics.integrationCoverage} className="mt-2" />
              </div>

              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-muted-foreground">Social channels connected</p>
                <p className="text-lg font-semibold">{overview.integrations.socialConnected}</p>
              </div>

              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-muted-foreground">Active contact sessions</p>
                <p className="text-lg font-semibold">{overview.contacts.activeSessions}</p>
              </div>

              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-muted-foreground">Peak conversation day (7d)</p>
                <p className="text-lg font-semibold">{analytics.peakConversationDay}</p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <MessageSquareIcon className="size-5 text-cyan-600" />
                7-Day Conversation Trend
              </CardTitle>
              <CardDescription>Daily incoming conversations with resolved/escalated overlays.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-2">
                {overview.trends.map((item) => {
                  const height = Math.max(8, Math.round((item.conversations / trendMax) * 120));
                  const resolvedHeight = Math.max(4, Math.round((item.resolved / trendMax) * 120));
                  const escalatedHeight = Math.max(4, Math.round((item.escalated / trendMax) * 120));
                  return (
                    <div key={item.key} className="flex flex-col items-center gap-2">
                      <div className="relative flex h-32 w-full items-end justify-center rounded-md border bg-muted/30 p-2">
                        <div className="w-6 rounded-sm bg-cyan-500/35" style={{ height }} />
                        <div className="absolute bottom-2 left-1/2 h-1 w-6 -translate-x-1/2 rounded-sm bg-emerald-500" style={{ bottom: `${resolvedHeight}px` }} />
                        <div className="absolute bottom-2 left-1/2 h-1 w-6 -translate-x-1/2 rounded-sm bg-red-500" style={{ bottom: `${escalatedHeight}px` }} />
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-medium">{item.label}</p>
                        <p className="text-[11px] text-muted-foreground">{item.conversations}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-cyan-500" />Conversations</span>
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />Resolved marker</span>
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-red-500" />Escalated marker</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <BookOpenIcon className="size-5 text-cyan-600" />
                7-Day KB Uploads
              </CardTitle>
              <CardDescription>Knowledge base ingestion trend by day.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {overview.trends.map((item) => {
                const width = Math.max(6, Math.round((item.uploads / uploadTrendMax) * 100));
                return (
                  <div key={`uploads-${item.key}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span>{item.label}</span>
                      <span className="font-medium">{item.uploads}</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted">
                      <div className="h-2 rounded-full bg-cyan-500/70" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Clock3Icon className="size-5 text-cyan-600" />
                Recent Conversations
              </CardTitle>
              <CardDescription>Latest activity across your support inbox.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {overview.recentConversations.length === 0 ? (
                <p className="text-sm text-muted-foreground">No conversations yet. Once users start chatting, activity appears here.</p>
              ) : (
                overview.recentConversations.map((item) => (
                  <div key={item.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{item.contactName}</p>
                      <p className="truncate text-xs text-muted-foreground">{item.contactEmail || "No email provided"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={statusBadgeClass[item.status]}>{statusLabel[item.status]}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/conversations/${item.id}`}>Open</Link>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <BookOpenIcon className="size-5 text-cyan-600" />
                Quick Access
              </CardTitle>
              <CardDescription>Jump to key operational screens.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button asChild className="w-full justify-between" variant="outline">
                <Link href="/conversations">
                  Conversations
                  <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              <Button asChild className="w-full justify-between" variant="outline">
                <Link href="/files">
                  Knowledge Base
                  <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              <Button asChild className="w-full justify-between" variant="outline">
                <Link href="/integrations">
                  Integrations
                  <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              <Button asChild className="w-full justify-between" variant="outline">
                <Link href="/billing">
                  Plans & Billing
                  <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
