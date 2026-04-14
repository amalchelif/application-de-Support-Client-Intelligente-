"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "convex/react";
import {
  MessageCircleIcon,
  MessageSquareIcon,
  RefreshCwIcon,
  SparklesIcon,
  UserCircle2Icon,
} from "lucide-react";
import { api } from "@workspace/backend/_generated/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";

type SocialInboxEvent = {
  _id: string;
  provider: "facebook" | "instagram";
  channel: "message" | "comment";
  direction: "incoming" | "outgoing";
  externalEventId: string;
  threadId?: string;
  actorId?: string;
  actorName?: string;
  text: string;
  createdAt: number;
  receivedAt: number;
};

type IntegrationRecord = {
  provider: "facebook" | "instagram";
  status: "connected" | "disconnected" | "error";
  enabled: boolean;
  displayName: string;
  accountId: string;
  responseMode: "comments" | "messages" | "both" | null;
  updatedAt: number | null;
};

type MessageThread = {
  threadId: string;
  label: string;
  lastAt: number;
  preview: string;
  incoming: number;
  outgoing: number;
};

function formatTime(value: number) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function Page() {
  const [activeThreadId, setActiveThreadId] = useState<string>("all");

  const messageEvents =
    (useQuery((api as any).private.socialInbox.listForDashboard, {
      provider: "facebook",
      channel: "message",
      limit: 300,
    }) as SocialInboxEvent[] | undefined) ?? [];

  const commentEvents =
    (useQuery((api as any).private.socialInbox.listForDashboard, {
      provider: "facebook",
      channel: "comment",
      limit: 300,
    }) as SocialInboxEvent[] | undefined) ?? [];

  const integrations =
    (useQuery((api as any).private.integrations.getMany, {}) as IntegrationRecord[] | undefined) ?? [];

  const facebookIntegration = integrations.find((item) => item.provider === "facebook") ?? null;

  const messageThreads = useMemo<MessageThread[]>(() => {
    const threadMap = new Map<string, MessageThread>();

    for (const item of messageEvents) {
      const threadId = item.threadId || item.actorId || item.externalEventId;
      if (!threadMap.has(threadId)) {
        threadMap.set(threadId, {
          threadId,
          label: item.actorName || item.actorId || "Facebook User",
          lastAt: item.createdAt,
          preview: item.text,
          incoming: 0,
          outgoing: 0,
        });
      }

      const existing = threadMap.get(threadId);
      if (!existing) continue;

      if (item.createdAt > existing.lastAt) {
        existing.lastAt = item.createdAt;
        existing.preview = item.text;
      }

      if (item.direction === "incoming") existing.incoming += 1;
      if (item.direction === "outgoing") existing.outgoing += 1;

      if (!existing.label || existing.label === "Facebook User") {
        existing.label = item.actorName || item.actorId || existing.label;
      }
    }

    return Array.from(threadMap.values()).sort((a, b) => b.lastAt - a.lastAt);
  }, [messageEvents]);

  useEffect(() => {
    if (activeThreadId !== "all") return;
    const first = messageThreads[0];
    if (first) {
      setActiveThreadId(first.threadId);
    }
  }, [messageThreads, activeThreadId]);

  const visibleMessageEvents = useMemo(() => {
    if (activeThreadId === "all") {
      return messageEvents.slice(0, 120);
    }
    return messageEvents.filter((item) => (item.threadId || item.actorId || item.externalEventId) === activeThreadId);
  }, [messageEvents, activeThreadId]);

  const messagesReceived = messageEvents.filter((item) => item.direction === "incoming").length;
  const commentsReceived = commentEvents.filter((item) => item.direction === "incoming").length;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <Card className="border-2 border-blue-500/20 bg-linear-to-br from-blue-500/10 via-background to-cyan-500/10">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-blue-600 text-white hover:bg-blue-700">Social Media</Badge>
            <Badge variant="outline">Facebook</Badge>
            <Badge variant={facebookIntegration?.status === "connected" ? "default" : "destructive"}>
              {facebookIntegration?.status ?? "disconnected"}
            </Badge>
          </div>
          <CardTitle className="text-3xl font-semibold">Facebook Inbox Monitor</CardTitle>
          <CardDescription className="max-w-3xl text-base">
            Watch incoming messages and comments in real time from your connected Facebook Page, with all AI replies in one timeline.
          </CardDescription>
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg border bg-background/70 px-3 py-2">
              <p className="text-muted-foreground">Response mode</p>
              <p className="font-medium">{facebookIntegration?.responseMode ?? "both"}</p>
            </div>
            <div className="rounded-lg border bg-background/70 px-3 py-2">
              <p className="text-muted-foreground">Incoming messages</p>
              <p className="font-medium">{messagesReceived}</p>
            </div>
            <div className="rounded-lg border bg-background/70 px-3 py-2">
              <p className="text-muted-foreground">Incoming comments</p>
              <p className="font-medium">{commentsReceived}</p>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue="messages" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-2 bg-transparent p-0">
          <TabsTrigger value="messages" className="rounded-md border px-3 py-2 data-[state=active]:bg-muted">
            <MessageCircleIcon className="mr-2 size-4" />
            Messages
          </TabsTrigger>
          <TabsTrigger value="comments" className="rounded-md border px-3 py-2 data-[state=active]:bg-muted">
            <MessageSquareIcon className="mr-2 size-4" />
            Comments
          </TabsTrigger>
        </TabsList>

        <TabsContent value="messages">
          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-1">
              <CardHeader>
                <CardTitle className="text-lg">Threads</CardTitle>
                <CardDescription>Pick a conversation to inspect full message flow.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-140 space-y-2 overflow-auto pr-1">
                  {messageThreads.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                      No Facebook messages stored yet.
                    </div>
                  ) : (
                    messageThreads.map((thread) => {
                      const isActive = activeThreadId === thread.threadId;
                      return (
                        <button
                          key={thread.threadId}
                          type="button"
                          onClick={() => setActiveThreadId(thread.threadId)}
                          className={cn(
                            "w-full rounded-lg border p-3 text-left transition",
                            isActive
                              ? "border-blue-500/50 bg-blue-500/10"
                              : "hover:border-blue-300/40 hover:bg-muted/40",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-medium">{thread.label}</p>
                            <span className="text-[11px] text-muted-foreground">{formatTime(thread.lastAt)}</span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{thread.preview}</p>
                          <div className="mt-2 flex gap-2 text-[11px]">
                            <Badge variant="outline">In {thread.incoming}</Badge>
                            <Badge variant="outline">Out {thread.outgoing}</Badge>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg">Live Timeline</CardTitle>
                  <CardDescription>
                    Incoming customer messages and AI replies from Facebook Messenger.
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => setActiveThreadId("all")}>
                  <RefreshCwIcon className="mr-2 size-4" />
                  Show All
                </Button>
              </CardHeader>
              <CardContent>
                <div className="max-h-140 space-y-3 overflow-auto pr-1">
                  {visibleMessageEvents.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                      No messages for this thread yet.
                    </div>
                  ) : (
                    visibleMessageEvents.map((item) => {
                      const outgoing = item.direction === "outgoing";
                      return (
                        <div
                          key={item._id}
                          className={cn("flex", outgoing ? "justify-end" : "justify-start")}
                        >
                          <div
                            className={cn(
                              "max-w-[90%] rounded-2xl px-4 py-3 shadow-sm",
                              outgoing
                                ? "bg-blue-600 text-white"
                                : "border bg-card text-foreground",
                            )}
                          >
                            <div className="mb-1 flex items-center gap-2 text-[11px] opacity-80">
                              <UserCircle2Icon className="size-3.5" />
                              <span>{outgoing ? "AI Reply" : item.actorName || item.actorId || "User"}</span>
                              <span>•</span>
                              <span>{formatTime(item.createdAt)}</span>
                            </div>
                            <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.text}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="comments">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Facebook Comments Stream</CardTitle>
              <CardDescription>
                All incoming comments and AI-generated comment replies tracked in your dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="max-h-155 space-y-3 overflow-auto pr-1">
                {commentEvents.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                    No comments captured yet. Once Facebook feed comment events arrive, they appear here.
                  </div>
                ) : (
                  commentEvents.map((item) => {
                    const outgoing = item.direction === "outgoing";
                    return (
                      <div key={item._id} className="rounded-xl border p-4">
                        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant={outgoing ? "default" : "secondary"}>
                            {outgoing ? "AI Reply" : "Incoming Comment"}
                          </Badge>
                          <span>{formatTime(item.createdAt)}</span>
                          {item.threadId ? <span>Thread: {item.threadId}</span> : null}
                          <span className="inline-flex items-center gap-1">
                            <SparklesIcon className="size-3.5" />
                            {item.actorName || item.actorId || (outgoing ? "Page" : "Facebook User")}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.text}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
