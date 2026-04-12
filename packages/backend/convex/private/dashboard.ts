import { ConvexError, v } from "convex/values";
import { query } from "../_generated/server";

function startOfDayMs(input: number) {
  const date = new Date(input);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function dayKey(input: number) {
  return new Date(startOfDayMs(input)).toISOString().slice(0, 10);
}

async function getAuthOrg(ctx: { auth: { getUserIdentity: () => Promise<any> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must be authenticated to access dashboard analytics.",
    });
  }

  const organizationId = identity.orgId as string | undefined;
  if (!organizationId) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must belong to an organization to access dashboard analytics.",
    });
  }

  return { organizationId };
}

export const getOverview = query({
  args: {},
  handler: async (ctx) => {
    const { organizationId } = await getAuthOrg(ctx);

    const [
      unresolvedConversations,
      escalatedConversations,
      resolvedConversations,
      recentConversationsRaw,
      knowledgeFiles,
      integrationConnections,
      subscription,
      contactSessions,
    ] = await Promise.all([
      ctx.db
        .query("conversations")
        .withIndex("by_status_and_organizationId", (q) =>
          q.eq("status", "unresolved").eq("organizationId", organizationId),
        )
        .collect(),
      ctx.db
        .query("conversations")
        .withIndex("by_status_and_organizationId", (q) =>
          q.eq("status", "escalated").eq("organizationId", organizationId),
        )
        .collect(),
      ctx.db
        .query("conversations")
        .withIndex("by_status_and_organizationId", (q) =>
          q.eq("status", "resolved").eq("organizationId", organizationId),
        )
        .collect(),
      ctx.db
        .query("conversations")
        .withIndex("by_organizationId", (q) => q.eq("organizationId", organizationId))
        .order("desc")
        .collect(),
      ctx.db
        .query("knowledgeFiles")
        .withIndex("by_organizationId", (q) => q.eq("organizationId", organizationId))
        .collect(),
      ctx.db
        .query("integrationConnections")
        .withIndex("by_organizationId", (q) => q.eq("organizationId", organizationId))
        .collect(),
      ctx.db
        .query("subscriptions")
        .withIndex("by_organizationId", (q) => q.eq("organizationId", organizationId))
        .first(),
      ctx.db
        .query("contactSession")
        .withIndex("by_organizationId", (q) => q.eq("organizationId", organizationId))
        .collect(),
    ]);

    const recentConversations = await Promise.all(
      recentConversationsRaw.slice(0, 6).map(async (conversation) => {
        const contactSession = await ctx.db.get(conversation.contactSessionId);
        return {
          id: conversation._id,
          status: conversation.status,
          createdAt: conversation._creationTime,
          contactName: contactSession?.name ?? "Unknown contact",
          contactEmail: contactSession?.email ?? "",
        };
      }),
    );

    const totalConversations =
      unresolvedConversations.length + escalatedConversations.length + resolvedConversations.length;

    const readyFiles = knowledgeFiles.filter((file) => file.ragStatus === "ready").length;
    const pendingFiles = knowledgeFiles.filter((file) => file.ragStatus === "pending").length;
    const replacedFiles = knowledgeFiles.filter((file) => file.ragStatus === "replaced").length;

    const connectedIntegrations = integrationConnections.filter(
      (item) => item.status === "connected" && item.enabled,
    ).length;

    const socialIntegrationsConnected = integrationConnections.filter(
      (item) => (item.provider === "facebook" || item.provider === "instagram") && item.status === "connected",
    ).length;

    const activeContactSessions = contactSessions.filter((item) => item.expiresAt > Date.now()).length;

    const trendDays = Array.from({ length: 7 }).map((_, index) => {
      const dayStart = startOfDayMs(Date.now() - (6 - index) * 24 * 60 * 60 * 1000);
      const key = dayKey(dayStart);
      return {
        key,
        dayStart,
        label: new Date(dayStart).toLocaleDateString("en-US", { weekday: "short" }),
        conversations: 0,
        resolved: 0,
        escalated: 0,
        uploads: 0,
      };
    });

    const trendMap = new Map(trendDays.map((item) => [item.key, item]));

    for (const conversation of recentConversationsRaw) {
      const key = dayKey(conversation._creationTime);
      const bucket = trendMap.get(key);
      if (!bucket) continue;
      bucket.conversations += 1;
      if (conversation.status === "resolved") bucket.resolved += 1;
      if (conversation.status === "escalated") bucket.escalated += 1;
    }

    for (const file of knowledgeFiles) {
      const key = dayKey(file._creationTime);
      const bucket = trendMap.get(key);
      if (!bucket) continue;
      bucket.uploads += 1;
    }

    return {
      conversations: {
        total: totalConversations,
        unresolved: unresolvedConversations.length,
        escalated: escalatedConversations.length,
        resolved: resolvedConversations.length,
      },
      knowledgeBase: {
        totalFiles: knowledgeFiles.length,
        readyFiles,
        pendingFiles,
        replacedFiles,
      },
      integrations: {
        connected: connectedIntegrations,
        total: integrationConnections.length,
        socialConnected: socialIntegrationsConnected,
      },
      contacts: {
        activeSessions: activeContactSessions,
        totalSessions: contactSessions.length,
      },
      billing: {
        plan: subscription?.plan ?? "free",
        status: subscription?.status ?? "not_started",
        isPro:
          subscription?.plan === "pro" &&
          (subscription?.status === "active" ||
            subscription?.status === "trialing" ||
            subscription?.status === "past_due"),
      },
      recentConversations,
      trends: trendDays,
    };
  },
});
