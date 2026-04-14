"use client";

import { useEffect, useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import {
  contactSessionIdAtomFamily,
  errorMessageAtom,
  loadingMessageAtom,
  organizationIdAtom,
  screenAtom,
  widgetSettingsAtom,
} from "@/modules/widget/atoms/widget-atoms";
import { WidgetHeader } from "../components/widget-header";
import { LoaderIcon } from "lucide-react";
import { api } from "@workspace/backend/_generated/api";
import { useAction, useConvex, useMutation } from "convex/react";
import { DEFAULT_WIDGET_SETTINGS } from "@/modules/widget/types";

type InitStep = "org" | "settings" | "session" | "done";

export const WidgetLoadingScreen = ({ organizationId }: { organizationId: string | null }) => {
  const [step, setStep] = useState<InitStep>("org");
  const setOrganizationId = useSetAtom(organizationIdAtom);
  const [sessionValid, setSessionValid] = useState(false);
  const loadingMessages = useAtomValue(loadingMessageAtom);
  const setErrorMessage = useSetAtom(errorMessageAtom);
  const setLoadingMessage = useSetAtom(loadingMessageAtom);
  const setScreen = useSetAtom(screenAtom);
  const setWidgetSettings = useSetAtom(widgetSettingsAtom);

  const contactSessionId = useAtomValue(contactSessionIdAtomFamily(organizationId || ""));
  const convex = useConvex();

  const validateOrganization = useAction(api.public.organizations.validate);
  useEffect(() => {
    if (step !== "org") return;

    setLoadingMessage("Finding organization ID...");
    if (!organizationId) {
      setErrorMessage("No organization ID provided. Please provide a valid organization ID to continue.");
      setScreen("error");
      return;
    }

    setLoadingMessage("Validating organization ID...");
    validateOrganization({ organizationId })
      .then((res) => {
        if (res.valid) {
          setOrganizationId(organizationId);
          setStep("settings");
        } else {
          setErrorMessage("Invalid organization ID provided. Please provide a valid organization ID to continue.");
          setScreen("error");
        }
      })
      .catch(() => {
        setErrorMessage("An error occurred while validating the organization ID. Please try again.");
        setScreen("error");
      });
  }, [step, organizationId, setErrorMessage, setScreen, setOrganizationId, validateOrganization, setLoadingMessage]);

  useEffect(() => {
    if (step !== "settings") return;

    if (!organizationId) {
      setWidgetSettings(DEFAULT_WIDGET_SETTINGS);
      setStep("session");
      return;
    }

    setLoadingMessage("Loading widget settings...");
    convex.query((api as any).public.widgetSettings.getPublic, { organizationId })
      .then((settings: typeof DEFAULT_WIDGET_SETTINGS | null | undefined) => {
        if (settings) {
          setWidgetSettings(settings);
        } else {
          setWidgetSettings(DEFAULT_WIDGET_SETTINGS);
        }
      })
      .catch(() => {
        setWidgetSettings(DEFAULT_WIDGET_SETTINGS);
      })
      .finally(() => {
        setStep("session");
      });
  }, [step, organizationId, convex, setWidgetSettings, setLoadingMessage]);

  const refreshSession = useMutation(api.public.contactSession.refresh);
  useEffect(() => {
    if (step !== "session") return;

    setLoadingMessage("Finding contact session...");

    if (!contactSessionId) {
      setSessionValid(false);
      setStep("done");
      return;
    }

    setLoadingMessage("Refreshing contact session...");

    refreshSession({ contactSessionId })
      .then((res) => {
        setSessionValid(res.valid);
        setStep("done");
      })
      .catch(() => {
        setSessionValid(false);
        setStep("done");
      });
  }, [step, contactSessionId, refreshSession, setLoadingMessage]);

  useEffect(() => {
    if (step !== "done") return;

    const hasValidSession = contactSessionId && sessionValid;
    setScreen(hasValidSession ? "selection" : "auth");
  }, [step, contactSessionId, sessionValid, setScreen]);

  return (
    <>
      <WidgetHeader>
        <div className="flex flex-col justify-between gap-y-2 px-2 py-6 font-semibold">
          <p className="text-3xl">Hi there!</p>
          <p className="text-lg">Let&apos;s get you started</p>
        </div>
      </WidgetHeader>
      <div className="flex flex-col items-center justify-center gap-y-4 p-4 text-muted-foreground">
        <LoaderIcon className="animate-spin" />

        <p className="text-sm">{loadingMessages || "Loading..."}</p>
      </div>
    </>
  );
};
