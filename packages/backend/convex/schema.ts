import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";




export default defineSchema({
    conversations: defineTable({
        threadId: v.string(),
        organizationId: v.string(),
        contactSessionId: v.id("contactSession"),
        status: v.union(
            v.literal("unresolved"),
             v.literal("escalated"),
             v.literal("resolved")
        ),

    }).index("by_organizationId", ["organizationId"])
    .index("by_contactSessionId", ["contactSessionId"])
    .index("by_threadId", ["threadId"])
    .index("by_status_and_organizationId", ["status", "organizationId"])
    ,
    contactSession: defineTable({
        name: v.string(),
        email: v.string(),
        organizationId: v.string(),
        expiresAt: v.number(),
        metadata: v.optional(v.object({
            userAgent: v.optional(v.string()),
            language: v.optional(v.string()),
            languages : v.optional(v.string()),
            platform: v.optional(v.string()),
            vendor: v.optional(v.string()),
            screenResolution: v.optional(v.string()),
            viewportSize: v.optional(v.string()),
            timezone: v.optional(v.string()),
            timezoneOffset: v.optional(v.number()),
            cookieEnabled: v.optional(v.boolean()),
            referrer: v.optional(v.string()),
            currentUrl: v.optional(v.string()),
        }))

    }).index("by_organizationId", ["organizationId"])
    .index("by_expiresAt", ["expiresAt"]), 
    knowledgeFiles: defineTable({
        organizationId: v.string(),
        filename: v.string(),
        mimetype: v.string(),
        storageId: v.id("_storage"),
        category: v.optional(v.string()),
        ragEntryId: v.string(),
        ragStatus: v.union(
            v.literal("pending"),
            v.literal("ready"),
            v.literal("replaced")
        ),
    })
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_ragEntryId", ["organizationId", "ragEntryId"])
    .index("by_ragStatus", ["ragStatus"]),
    widgetSettings: defineTable({
        organizationId: v.string(),
        widgetTitle: v.string(),
        widgetSubtitle: v.string(),
        voiceGreeting: v.string(),
        chatSuggestions: v.array(v.string()),
        voiceEnabled: v.boolean(),
        updatedAt: v.number(),
    })
    .index("by_organizationId", ["organizationId"]),
    subscriptions: defineTable({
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
            v.literal("paused")
        ),
        stripeCustomerId: v.optional(v.string()),
        stripeSubscriptionId: v.optional(v.string()),
        stripePriceId: v.optional(v.string()),
        currentPeriodEnd: v.optional(v.number()),
        cancelAtPeriodEnd: v.optional(v.boolean()),
        updatedAt: v.number(),
    })
    .index("by_organizationId", ["organizationId"])
    .index("by_stripeCustomerId", ["stripeCustomerId"])
    .index("by_stripeSubscriptionId", ["stripeSubscriptionId"]),
    integrationConnections: defineTable({
        organizationId: v.string(),
        provider: v.union(
            v.literal("stripe"),
            v.literal("livekit"),
            v.literal("zendesk"),
            v.literal("slack"),
            v.literal("facebook"),
            v.literal("instagram"),
            v.literal("catalog")
        ),
        status: v.union(
            v.literal("connected"),
            v.literal("disconnected"),
            v.literal("error")
        ),
        enabled: v.boolean(),
        displayName: v.optional(v.string()),
        accountId: v.optional(v.string()),
        apiBaseUrl: v.optional(v.string()),
        notes: v.optional(v.string()),
        responseMode: v.optional(v.union(
            v.literal("comments"),
            v.literal("messages"),
            v.literal("both")
        )),
        hasSecret: v.boolean(),
        secretSuffix: v.optional(v.string()),
        lastError: v.optional(v.string()),
        updatedAt: v.number(),
    })
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_provider", ["organizationId", "provider"]),
    integrationApiCredentials: defineTable({
        organizationId: v.string(),
        provider: v.union(v.literal("catalog"), v.literal("facebook"), v.literal("instagram")),
        publicKey: v.string(),
        secretKey: v.string(),
        enabled: v.boolean(),
        updatedAt: v.number(),
    })
    .index("by_organizationId_and_provider", ["organizationId", "provider"])
    .index("by_provider_and_publicKey", ["provider", "publicKey"])
    .index("by_publicKey", ["publicKey"]),
    socialInboxEvents: defineTable({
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
        receivedAt: v.number(),
        metadata: v.optional(v.string()),
    })
    .index("by_organizationId_and_provider_and_channel_receivedAt", ["organizationId", "provider", "channel", "receivedAt"])
    .index("by_organizationId_and_receivedAt", ["organizationId", "receivedAt"])
    .index("by_provider_and_externalEventId", ["provider", "externalEventId"]),
    catalogProducts: defineTable({
        organizationId: v.string(),
        externalId: v.string(),
        name: v.string(),
        sku: v.optional(v.string()),
        stock: v.number(),
        price: v.optional(v.number()),
        currency: v.optional(v.string()),
        status: v.optional(v.string()),
        updatedAt: v.number(),
        source: v.optional(v.string()),
    })
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_externalId", ["organizationId", "externalId"]),
    webhookDeliveries: defineTable({
        organizationId: v.string(),
        provider: v.union(v.literal("catalog"), v.literal("facebook")),
        publicKey: v.string(),
        deliveryId: v.string(),
        signature: v.string(),
        timestamp: v.number(),
        receivedAt: v.number(),
    })
    .index("by_publicKey_and_deliveryId", ["publicKey", "deliveryId"])
    .index("by_receivedAt", ["receivedAt"]),
    users: defineTable({
        name: v.string()
    })
})