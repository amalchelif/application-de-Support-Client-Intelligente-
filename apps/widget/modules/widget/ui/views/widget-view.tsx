"use client";

import { FC } from "react";
import { useAtomValue } from "jotai";
import { WidgetAuthScreen } from "../screens/widget-auth-screen";
import { screenAtom } from "../../atoms/widget-atoms";
import { WidgetErrorScreen } from "../screens/widget-error-screen";
import { WidgetLoadingScreen } from "../screens/widget-loading-screen";
import { WidgetSelectionScreen } from "../screens/widget-selection-screen";
import { WidgetChatScreen } from "../screens/widget-chat-screen";
import {WidgetInboxScreen} from "@/modules/widget/ui/screens/widget-inbox-screen";
import { WidgetVoiceScreen } from "../screens/widget-voice-screen";
import { WidgetContactScreen } from "../screens/widget-contact-screen";

interface Props {
    organizationId: string | null;
};

export const WidgetView: FC<Props> = ({ organizationId })=>{
    const screen = useAtomValue(screenAtom);

    const screenComponent = {
        error: <WidgetErrorScreen/>,
        loading: <WidgetLoadingScreen organizationId={organizationId}/>,
        selection: <WidgetSelectionScreen/>,
        voice: <WidgetVoiceScreen/>,
        auth: <WidgetAuthScreen/>,
        inbox: <WidgetInboxScreen/>,
        chat: <WidgetChatScreen/>,
        contact: <WidgetContactScreen/>,
    }
 return(
    <main className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border bg-muted">
       
        {screenComponent[screen]}
       
    </main>
 ) 
}