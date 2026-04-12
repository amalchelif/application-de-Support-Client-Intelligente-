"use client";

import {useAtom, useAtomValue, useSetAtom} from "jotai";
import {
    contactSessionIdAtomFamily, conversationIdAtom,
    organizationIdAtom,
    screenAtom
} from "@/modules/widget/atoms/widget-atoms";
import { WidgetHeader } from "../components/widget-header";
import { ArrowLeftIcon, Clock3Icon } from "lucide-react";
import {WidgetFooter} from "@/modules/widget/ui/components/widget-footer";
import {Button} from "@workspace/ui/components/button";
import {usePaginatedQuery} from "convex/react";
import {api} from "@workspace/backend/_generated/api";
import {formatDistanceToNow} from "date-fns";
import {ConversationStatusIcon, } from "@workspace/ui/components/conversation-status-icon";
import {useInfiniteScroll} from "@workspace/ui/hooks/use-infinite-scroll";
import {InfiniteScrollTrigger} from "@workspace/ui/components/infinite-scroll-trigger";


export const WidgetInboxScreen = () => {

        const setScreen = useSetAtom((screenAtom));
        const organizationId = useAtomValue(organizationIdAtom);
        const setConversationId = useSetAtom(conversationIdAtom)

        const contactSessionId = useAtomValue(
            contactSessionIdAtomFamily(organizationId || "")
        );

        const conversations = usePaginatedQuery(
            api.public.conversations.getMany,
            contactSessionId ? {contactSessionId} : "skip",
            {initialNumItems: 10 }

        )

    const {topElementRef, handleLoadMore, canLoadMore, isLoadingMore}= useInfiniteScroll({
        status: conversations.status,
        loadMore: conversations.loadMore,
        loadSize: 10,
    })

    return (
        <>
            <WidgetHeader>
                <div className="flex items-center gap-x-2">
                    <Button
                    variant="ghost"
                    size="icon"
                    onClick={()=>setScreen("selection")}
                    >
                        <ArrowLeftIcon/>
                    </Button>
                    <p>Inbox</p>
                </div>
            </WidgetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-y-3 overflow-y-auto p-4">
                {conversations?.results.length === 0 ? (
                    <div className="rounded-xl border border-dashed bg-background p-4 text-sm text-muted-foreground">
                        No conversations yet. Start a new chat from Home and it will appear here.
                    </div>
                ) : conversations?.results.map((conversations)=>(
                    <Button
                    className="h-auto w-full justify-between rounded-xl border bg-background px-4 py-3"
                    key={conversations._id}
                    onClick={()=>{
                        setConversationId(conversations._id)
                        setScreen("chat")
                    }}
                    variant={"outline"}
                    >
                        <div className="flex w-full flex-col gap-3 overflow-hidden text-start">
                            <div className="flex w-full items-center justify-between gap-x-2">
                                <p className="text-muted-foreground text-xs">Conversation</p>
                                <div className="flex items-center gap-1 text-muted-foreground text-xs">
                                    <Clock3Icon className="size-3" />
                                    {formatDistanceToNow(new Date(conversations.creationTime))}
                                </div>
                            </div>
                            <div className="flex w-full items-center justify-between gap-x-2 ">
                                <p className="line-clamp-2 text-sm">
                                    {conversations.lastMessage
                                        ? conversations.lastMessage.text
                                        : "No messages yet"}
                                </p>
                                <ConversationStatusIcon status={conversations.status} />
                            </div>
                        </div>
                    </Button>
                ))}
                <InfiniteScrollTrigger canLoadMore={canLoadMore} isLoadingMore={isLoadingMore} onLoadMore={handleLoadMore} ref={topElementRef}/>
            </div>

            <WidgetFooter/>
        </>
    )
}