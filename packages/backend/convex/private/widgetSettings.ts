import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";

const DEFAULT_WIDGET_SETTINGS = {
    widgetTitle: "Hi there!",
    widgetSubtitle: "Let's get you started",
    voiceGreeting: "Hi, you're connected. I'm Alex from customer support. What can I help you with today?",
    chatSuggestions: [
        "Where is my order?",
        "I want to change my delivery address",
        "I need to speak to a human",
    ],
    voiceEnabled: true,
};

export const getOne = query({
    args: {},
    handler: async (ctx) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must be authenticated to access widget settings",
            });
        }

        const orgId = identity.orgId as string;
        if (!orgId) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must belong to an organization to access widget settings",
            });
        }

        const settings = await ctx.db
            .query("widgetSettings")
            .withIndex("by_organizationId", (q) => q.eq("organizationId", orgId))
            .first();

        if (!settings) {
            return DEFAULT_WIDGET_SETTINGS;
        }

        return {
            widgetTitle: settings.widgetTitle,
            widgetSubtitle: settings.widgetSubtitle,
            voiceGreeting: settings.voiceGreeting,
            chatSuggestions: settings.chatSuggestions,
            voiceEnabled: settings.voiceEnabled,
        };
    },
});

export const upsert = mutation({
    args: {
        widgetTitle: v.string(),
        widgetSubtitle: v.string(),
        voiceGreeting: v.string(),
        chatSuggestions: v.array(v.string()),
        voiceEnabled: v.boolean(),
    },
    handler: async (ctx, args) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must be authenticated to update widget settings",
            });
        }

        const orgId = identity.orgId as string;
        if (!orgId) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must belong to an organization to update widget settings",
            });
        }

        const payload = {
            organizationId: orgId,
            widgetTitle: args.widgetTitle.trim(),
            widgetSubtitle: args.widgetSubtitle.trim(),
            voiceGreeting: args.voiceGreeting.trim(),
            chatSuggestions: args.chatSuggestions,
            voiceEnabled: args.voiceEnabled,
            updatedAt: Date.now(),
        };

        const existing = await ctx.db
            .query("widgetSettings")
            .withIndex("by_organizationId", (q) => q.eq("organizationId", orgId))
            .first();

        if (existing) {
            await ctx.db.patch(existing._id, payload);
            return existing._id;
        }

        return await ctx.db.insert("widgetSettings", payload);
    },
});
