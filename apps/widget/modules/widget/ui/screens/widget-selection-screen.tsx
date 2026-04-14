"use client";


import { Button } from "@workspace/ui/components/button";
import { WidgetHeader } from "../components/widget-header";
import { ChevronRightIcon, MessageSquareTextIcon, PhoneCallIcon, HeadsetIcon } from "lucide-react";
import { useAtomValue, useSetAtom } from "jotai";
import { contactSessionIdAtomFamily, conversationIdAtom, errorMessageAtom, organizationIdAtom, screenAtom, widgetSettingsAtom } from "../../atoms/widget-atoms";
import { useMutation } from "convex/react";
import { api } from "@workspace/backend/_generated/api";
import { useState } from "react";
import {WidgetFooter} from "@/modules/widget/ui/components/widget-footer";



export const WidgetSelectionScreen = () => {
    const setScreen = useSetAtom(screenAtom);
    const setErrorMessage = useSetAtom(errorMessageAtom);
    const organizationId = useAtomValue(organizationIdAtom);
    const setConversationId = useSetAtom(conversationIdAtom);
    const contactSessionId = useAtomValue(
        contactSessionIdAtomFamily(organizationId || "")
    );
    const widgetSettings = useAtomValue(widgetSettingsAtom);

    const createConversation = useMutation(api.public.conversations.create);
    const [isPending, setIsPending] = useState(false);

    const handleNewConversation = async ()=> {
        

        if(!organizationId){
            setScreen("error");
            setErrorMessage("Missing Organization ID");
            return;
        }

        if(!contactSessionId){
            setScreen("auth");
            return;
        }
        setIsPending(true);

        try {
            const conversationId = await createConversation({
                contactSessionId,
                organizationId,
            });
            setConversationId(conversationId)
            setScreen("chat");
        } catch {
            setScreen("error");
        } finally{
            setIsPending(false);
        }
    };

    return (
        <>
            <WidgetHeader>
                <div className="flex flex-col justify-between gap-y-2 px-2 py-6 font-semibold">
                    <p className="text-3xl">
                        {widgetSettings.widgetTitle}
                    </p>
                    <p className="text-lg">
                        {widgetSettings.widgetSubtitle}
                    </p>
                </div>
            </WidgetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-y-4 overflow-y-auto p-4">
                <Button className="h-16 w-full justify-between" variant="outline" 
                onClick={handleNewConversation}
                disabled={isPending}
                >
                    <div className="flex items-center gap-x-2">
                        <MessageSquareTextIcon className="size-4"/>
                        <span>Start Chat</span>
                    </div>
                    <ChevronRightIcon/>
                                </Button>

                                <Button
                                    className="h-16 w-full justify-between"
                                    variant="outline"
                                    onClick={() => setScreen("voice")}
                                    disabled={!widgetSettings.voiceEnabled}
                                >
                                    <div className="flex items-center gap-x-2">
                                        <PhoneCallIcon className="size-4" />
                                        <span>Start Voice Call</span>
                                    </div>
                                    <ChevronRightIcon />
                                </Button>
                                {!widgetSettings.voiceEnabled ? (
                                    <p className="text-xs text-muted-foreground px-1">
                                        Voice assistant is currently disabled for this organization.
                                    </p>
                                ) : null}

                <Button
                    className="h-16 w-full justify-between"
                    variant="outline"
                    onClick={() => setScreen("contact")}
                >
                    <div className="flex items-center gap-x-2">
                        <HeadsetIcon className="size-4" />
                        <span>Contact Support</span>
                    </div>
                    <ChevronRightIcon />
                </Button>
            </div>

            <WidgetFooter/>


        </>
    )
}