import { v } from "convex/values";
import { query } from "../_generated/server";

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

export const getPublic = query({
    args: {
        organizationId: v.string(),
    },
    handler: async (ctx, args) => {
        const settings = await ctx.db
            .query("widgetSettings")
            .withIndex("by_organizationId", (q) => q.eq("organizationId", args.organizationId))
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
