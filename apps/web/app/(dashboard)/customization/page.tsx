"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@workspace/backend/_generated/api";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Textarea } from "@workspace/ui/components/textarea";
import { Switch } from "@workspace/ui/components/switch";

const DEFAULT_SUGGESTIONS = [
  "Where is my order?",
  "I want to change my delivery address",
  "I need to speak to a human",
];

const Page = () => {
  const settings = useQuery((api as any).private.widgetSettings.getOne, {});
  const upsertSettings = useMutation((api as any).private.widgetSettings.upsert);

  const [widgetTitle, setWidgetTitle] = useState("Hi there!");
  const [widgetSubtitle, setWidgetSubtitle] = useState("Let's get you started");
  const [voiceGreeting, setVoiceGreeting] = useState(
    "Hi, you're connected. I'm Alex from customer support. What can I help you with today?",
  );
  const [chatSuggestionsText, setChatSuggestionsText] = useState(DEFAULT_SUGGESTIONS.join("\n"));
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!settings) return;
    setWidgetTitle(settings.widgetTitle ?? "Hi there!");
    setWidgetSubtitle(settings.widgetSubtitle ?? "Let's get you started");
    setVoiceGreeting(
      settings.voiceGreeting ??
        "Hi, you're connected. I'm Alex from customer support. What can I help you with today?",
    );
    setChatSuggestionsText((settings.chatSuggestions ?? DEFAULT_SUGGESTIONS).join("\n"));
    setVoiceEnabled(settings.voiceEnabled ?? true);
  }, [settings]);

  const onSave = async () => {
    const suggestions = chatSuggestionsText
      .split("\n")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .slice(0, 8);

    if (!widgetTitle.trim() || !widgetSubtitle.trim() || !voiceGreeting.trim()) {
      setMessage("Title, subtitle, and voice greeting are required.");
      return;
    }

    if (suggestions.length === 0) {
      setMessage("Add at least one chat suggestion.");
      return;
    }

    setIsSaving(true);
    setMessage("");
    try {
      await upsertSettings({
        widgetTitle: widgetTitle.trim(),
        widgetSubtitle: widgetSubtitle.trim(),
        voiceGreeting: voiceGreeting.trim(),
        chatSuggestions: suggestions,
        voiceEnabled,
      });
      setMessage("Widget customization saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save widget customization.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Widget Customization</h1>
        <p className="text-sm text-muted-foreground">
          Configure assistant onboarding copy, voice greeting, and quick chat suggestions.
        </p>
      </section>

      <section className="space-y-4 rounded-lg border bg-background p-4">
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="widget-title">
            Widget Title
          </label>
          <Input
            id="widget-title"
            value={widgetTitle}
            onChange={(event) => setWidgetTitle(event.target.value)}
            disabled={isSaving}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="widget-subtitle">
            Widget Subtitle
          </label>
          <Input
            id="widget-subtitle"
            value={widgetSubtitle}
            onChange={(event) => setWidgetSubtitle(event.target.value)}
            disabled={isSaving}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="voice-greeting">
            Voice Greeting
          </label>
          <Textarea
            id="voice-greeting"
            value={voiceGreeting}
            onChange={(event) => setVoiceGreeting(event.target.value)}
            rows={3}
            disabled={isSaving}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="chat-suggestions">
            Chat Suggestions (one per line)
          </label>
          <Textarea
            id="chat-suggestions"
            value={chatSuggestionsText}
            onChange={(event) => setChatSuggestionsText(event.target.value)}
            rows={5}
            disabled={isSaving}
          />
        </div>

        <div className="flex items-center gap-3">
          <Switch id="voice-enabled" checked={voiceEnabled} onCheckedChange={setVoiceEnabled} disabled={isSaving} />
          <label htmlFor="voice-enabled" className="text-sm">
            Enable voice assistant in widget
          </label>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" onClick={onSave} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </div>

        {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      </section>
    </div>
  );
};

export default Page;
