"use client";

import { useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { useMutation } from "convex/react";
import {
  ArrowLeftIcon,
  MailIcon,
  MessageSquareTextIcon,
  PhoneCallIcon,
  UserRoundCogIcon,
} from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import { WidgetHeader } from "../components/widget-header";
import { api } from "@workspace/backend/_generated/api";
import {
  contactSessionIdAtomFamily,
  conversationIdAtom,
  organizationIdAtom,
  screenAtom,
  widgetSettingsAtom,
} from "../../atoms/widget-atoms";
import { WidgetFooter } from "../components/widget-footer";

export const WidgetContactScreen = () => {
  const setScreen = useSetAtom(screenAtom);
  const organizationId = useAtomValue(organizationIdAtom);
  const conversationId = useAtomValue(conversationIdAtom);
  const setConversationId = useSetAtom(conversationIdAtom);
  const contactSessionId = useAtomValue(contactSessionIdAtomFamily(organizationId || ""));
  const setContactSessionId = useSetAtom(
    contactSessionIdAtomFamily(organizationId || ""),
  );
  const widgetSettings = useAtomValue(widgetSettingsAtom);
  const createConversation = useMutation(api.public.conversations.create);
  const setConversationStatus = useMutation(api.public.conversations.setStatus);

  const [isEscalating, setIsEscalating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const onRequestHuman = async () => {
    if (!organizationId || !contactSessionId) {
      setStatusMessage("Please complete contact details before escalating.");
      setScreen("auth");
      return;
    }

    setIsEscalating(true);
    setStatusMessage(null);

    try {
      const ensuredConversationId =
        conversationId ||
        (await createConversation({
          organizationId,
          contactSessionId,
        }));

      if (!conversationId) {
        setConversationId(ensuredConversationId);
      }

      await setConversationStatus({
        conversationId: ensuredConversationId,
        contactSessionId,
        status: "escalated",
      });

      setStatusMessage("A human support request has been created. You can continue in chat.");
      setScreen("chat");
    } catch {
      setStatusMessage("We could not request a human agent right now. Please try again.");
    } finally {
      setIsEscalating(false);
    }
  };

  return (
    <>
      <WidgetHeader>
        <div className="flex items-center gap-x-2">
          <Button variant="ghost" size="icon" onClick={() => setScreen("selection")}>
            <ArrowLeftIcon />
          </Button>
          <p>Contact Support</p>
        </div>
      </WidgetHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <section className="rounded-xl border bg-background p-4">
          <h2 className="text-base font-semibold">Need help from a human?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Request escalation directly here, then continue the conversation with full context.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Button type="button" onClick={() => void onRequestHuman()} disabled={isEscalating}>
              <UserRoundCogIcon className="size-4" />
              {isEscalating ? "Requesting..." : "Request Human Agent"}
            </Button>
          </div>
          {statusMessage ? (
            <p className="mt-2 text-xs text-muted-foreground">{statusMessage}</p>
          ) : null}
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="outline"
            className="h-auto min-h-24 flex-col items-start gap-2 rounded-xl p-4 text-left"
            onClick={() => setScreen("chat")}
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <MessageSquareTextIcon className="size-4" />
              Start Live Chat
            </div>
            <p className="text-xs text-muted-foreground">
              Fastest option for order updates, billing, and technical questions.
            </p>
          </Button>

          <Button
            variant="outline"
            className="h-auto min-h-24 flex-col items-start gap-2 rounded-xl p-4 text-left"
            disabled={!widgetSettings.voiceEnabled}
            onClick={() => setScreen("voice")}
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <PhoneCallIcon className="size-4" />
              Start Voice Call
            </div>
            <p className="text-xs text-muted-foreground">
              Talk through your issue in real time with guided voice assistance.
            </p>
          </Button>
        </section>

        <section className="rounded-xl border bg-background p-4">
          <div className="flex items-start gap-3">
            <MailIcon className="mt-0.5 size-4 text-muted-foreground" />
            <div>
              <p className="text-sm font-medium">Session details</p>
              <p className="text-xs text-muted-foreground">
                If your contact details changed, refresh your support session and re-enter them.
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (!organizationId) return;
                setContactSessionId(null);
                setScreen("auth");
              }}
            >
              Update Contact Details
            </Button>
          </div>
        </section>
      </div>

      <WidgetFooter />
    </>
  );
};
