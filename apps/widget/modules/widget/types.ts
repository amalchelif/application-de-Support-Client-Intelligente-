import { WIDGET_SCREENS } from "@/modules/widget/constants";


export type WidgetScreen = typeof WIDGET_SCREENS[number];

export type WidgetSettings = {
	widgetTitle: string;
	widgetSubtitle: string;
	voiceGreeting: string;
	chatSuggestions: string[];
	voiceEnabled: boolean;
};

export const DEFAULT_WIDGET_SETTINGS: WidgetSettings = {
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