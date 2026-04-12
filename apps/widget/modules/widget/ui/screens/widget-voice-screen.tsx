"use client";

import { useEffect, useRef, useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { ArrowLeftIcon, PhoneCallIcon, PhoneOffIcon, VolumeXIcon } from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import { WidgetHeader } from "../components/widget-header";
import { api } from "@workspace/backend/_generated/api";
import { contactSessionIdAtomFamily, conversationIdAtom, organizationIdAtom, screenAtom, widgetSettingsAtom } from "../../atoms/widget-atoms";
import { useVoice } from "../../hooks/use-voice";
import { useAction, useMutation, useQuery } from "convex/react";

function normalizePrompt(prompt: string): string {
  return prompt.toLowerCase().replace(/\s+/g, " ").trim();
}

function wantsHuman(prompt: string): boolean {
  const value = normalizePrompt(prompt);
  return /\b(human|operator|agent|person|representative)\b/.test(value);
}

function wantsResolve(prompt: string): boolean {
  const value = normalizePrompt(prompt);
  if (value.length <= 24 && /^(thanks?|thank you|ok|okay|kk|bye|goodbye|done|fixed|resolved)$/.test(value)) {
    return true;
  }

  return /\b(bye|goodbye|terminate|end (the )?(call|chat|conversation)|close (the )?(ticket|conversation)|resolved|fixed|done)\b/.test(value);
}

type TranscriptLine = { role: "user" | "assistant"; text: string };

function transcriptHasUserAfter(lines: TranscriptLine[], userLineIndex: number): boolean {
  for (let j = userLineIndex + 1; j < lines.length; j += 1) {
    if (lines[j]?.role === "user") return true;
  }
  return false;
}

export const WidgetVoiceScreen = () => {
  const setScreen = useSetAtom(screenAtom);
  const setConversationId = useSetAtom(conversationIdAtom);
  const organizationId = useAtomValue(organizationIdAtom);
  const conversationId = useAtomValue(conversationIdAtom);
  const contactSessionId = useAtomValue(contactSessionIdAtomFamily(organizationId || ""));
  const widgetSettings = useAtomValue(widgetSettingsAtom);
  const createConversation = useMutation(api.public.conversations.create);
  const setConversationStatus = useMutation(api.public.conversations.setStatus);
  const createVoiceTurn = useAction(api.public.messages.createVoiceTurn);
  const conversation = useQuery(
    api.public.conversations.getOne,
    conversationId && contactSessionId
      ? {
          conversationId,
          contactSessionId,
        }
      : "skip",
  );
  const { isAvailable, isConnected, isConnecting, isSpeaking, transcript, startCall, endCall, speakText, appendAssistantMessage, interruptAssistant } = useVoice();
  const syncedTranscriptCountRef = useRef(0);
  const transcriptRef = useRef(transcript);
  transcriptRef.current = transcript;
  /** Increments when we start handling a user line; stale completions are dropped after interrupt. */
  const latestVoiceRequestIdRef = useRef(0);
  /** Bumps on each Start Call so we play exactly one greeting per call. */
  const [voiceCallSession, setVoiceCallSession] = useState(0);
  const lastGreetedSessionRef = useRef(0);

  const lastUserPrompt = (): string | undefined => {
    const t = transcriptRef.current;
    for (let i = t.length - 1; i >= 0; i -= 1) {
      if (t[i]?.role === "user") return t[i]?.text?.trim();
    }
    return undefined;
  };

  useEffect(() => {
    if (!isConnected) {
      syncedTranscriptCountRef.current = 0;
    }
  }, [isConnected]);

  useEffect(() => {
    if (!isConnected || voiceCallSession === 0) return;
    if (lastGreetedSessionRef.current === voiceCallSession) return;
    lastGreetedSessionRef.current = voiceCallSession;
    const greeting = widgetSettings.voiceGreeting;
    appendAssistantMessage(greeting);
    speakText(greeting);
  }, [isConnected, voiceCallSession, appendAssistantMessage, speakText, widgetSettings.voiceGreeting]);

  const ensureConversation = async () => {
    if (!organizationId || !contactSessionId) {
      return;
    }
    if (conversationId) {
      return;
    }

    const newConversationId = await createConversation({
      organizationId,
      contactSessionId,
    });
    setConversationId(newConversationId);
  };

  useEffect(() => {
    let cancelled = false;

    const syncVoiceQuestions = async () => {
      if (!isConnected) return;
      if (!organizationId || !contactSessionId) return;

      if (!conversation?.threadId || cancelled) return;
      if (conversation.status === "resolved" || conversation.status === "escalated") return;

      while (!cancelled && syncedTranscriptCountRef.current < transcriptRef.current.length) {
        const i = syncedTranscriptCountRef.current;
        const item = transcriptRef.current[i];
        if (!item) break;

        if (item.role !== "user") {
          syncedTranscriptCountRef.current = i + 1;
          continue;
        }

        const prompt = item.text.trim();
        syncedTranscriptCountRef.current = i + 1;

        if (!prompt) {
          continue;
        }

        const requestId = ++latestVoiceRequestIdRef.current;

        try {
          if (wantsHuman(prompt)) {
            await setConversationStatus({
              conversationId: conversation._id,
              contactSessionId,
              status: "escalated",
            });
            if (cancelled || requestId !== latestVoiceRequestIdRef.current) continue;
            const text = "Conversation escalated to a human operator.";
            appendAssistantMessage(text);
            speakText(text);
            continue;
          }

          if (wantsResolve(prompt)) {
            await setConversationStatus({
              conversationId: conversation._id,
              contactSessionId,
              status: "resolved",
            });
            if (cancelled || requestId !== latestVoiceRequestIdRef.current) continue;
            const text = "Conversation marked as resolved. Thank you.";
            appendAssistantMessage(text);
            speakText(text);
            continue;
          }

          const turnPromise = createVoiceTurn({
            threadId: conversation.threadId,
            prompt,
            contactSessionId,
          });

          const interruptPoll = new Promise<"interrupt">((resolve) => {
            const id = window.setInterval(() => {
              if (cancelled || transcriptHasUserAfter(transcriptRef.current, i)) {
                window.clearInterval(id);
                resolve("interrupt");
              }
            }, 20);
            turnPromise.finally(() => {
              window.clearInterval(id);
            });
          });

          const raced = await Promise.race([
            turnPromise.then((turn) => ({ kind: "turn" as const, turn })),
            interruptPoll.then(() => ({ kind: "interrupt" as const })),
          ]);

          if (raced.kind === "interrupt") {
            void turnPromise.catch(() => {
              // Orphaned request after barge-in; ignore failures.
            });
            continue;
          }

          if (cancelled || requestId !== latestVoiceRequestIdRef.current) {
            continue;
          }

          if (lastUserPrompt() !== prompt) {
            continue;
          }

          const turn = raced.turn;
          if (turn?.answer) {
            appendAssistantMessage(turn.answer);
            speakText(turn.answer);
          }
        } catch {
          // Keep voice flow stable even if backend calls fail.
        }
      }
    };

    void syncVoiceQuestions();

    return () => {
      cancelled = true;
    };
  }, [
    transcript,
    isConnected,
    conversation,
    organizationId,
    contactSessionId,
    createVoiceTurn,
    setConversationStatus,
    speakText,
    appendAssistantMessage,
  ]);

  const onEndCall = async () => {
    if (conversation && contactSessionId && conversation.status !== "resolved") {
      try {
        await setConversationStatus({
          conversationId: conversation._id,
          contactSessionId,
          status: "resolved",
        });
      } catch {
        // Keep end-call action resilient even if status update fails.
      }
    }
    endCall();
  };

  return (
    <>
      <WidgetHeader className="flex items-center justify-between">
        <div className="flex items-center gap-x-2">
          <Button size="icon" variant="ghost" onClick={() => setScreen("selection")}>
            <ArrowLeftIcon />
          </Button>
          <p>Voice Assistant</p>
        </div>
      </WidgetHeader>
      

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {!isAvailable ? (
          <div className="rounded-md border bg-background p-3 text-sm text-muted-foreground">
            Voice assistant is not configured for this organization yet.
          </div>
        ) : null}

        {!widgetSettings.voiceEnabled ? (
          <div className="rounded-md border bg-background p-3 text-sm text-muted-foreground">
            Voice assistant is disabled for this organization.
          </div>
        ) : null}

        <div className="rounded-md border bg-background p-3 text-sm">
          <p>Status: {isConnected ? "Connected" : isConnecting ? "Connecting..." : "Idle"}</p>
          <p>Assistant speaking: {isSpeaking ? "Yes" : "No"}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={async () => {
              await ensureConversation();
              setVoiceCallSession((s) => s + 1);
              startCall();
            }}
            disabled={!isAvailable || !widgetSettings.voiceEnabled || isConnecting || isConnected}
          >
            <PhoneCallIcon className="mr-2 size-4" />
            Start Call
          </Button>
          <Button type="button" variant="outline" onClick={onEndCall} disabled={!isConnected && !isConnecting}>
            <PhoneOffIcon className="mr-2 size-4" />
            End Call
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              // Invalidate in-flight turn so old answers cannot be replayed after user interruption.
              latestVoiceRequestIdRef.current += 1;
              interruptAssistant();
            }}
            disabled={!isConnected}
          >
            <VolumeXIcon className="mr-2 size-4" />
            Interrupt
          </Button>
        </div>

        <div className="rounded-md border bg-background p-3 text-sm space-y-2">
          <p className="text-xs text-muted-foreground">
            Voice replies are generated by your app knowledge base and then spoken in the call.
          </p>
          <p className="text-xs text-muted-foreground">
            If assistant is talking, press Interrupt and speak immediately.
          </p>
          <p className="font-medium">Transcript</p>
          {transcript.length === 0 ? (
            <p className="text-muted-foreground">No transcript yet.</p>
          ) : (
            transcript.map((item, index) => (
              <p key={`${item.role}-${index}`}>
                <span className="font-medium">{item.role === "user" ? "You" : "Assistant"}:</span> {item.text}
              </p>
            ))
          )}
        </div>
      </div>
    </>
  );
};
