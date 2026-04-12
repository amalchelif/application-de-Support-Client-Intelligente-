"use client"

import { getCountryFlagUrl, getCountryFromTimeZone } from "@/lib/country-utils"
import { api } from "@workspace/backend/_generated/api"
import { ConversationStatusIcon } from "@workspace/ui/components/conversation-status-icon"
import { DicebearAvatar } from "@workspace/ui/components/dicebear-avatar"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select"
import { cn } from "@workspace/ui/lib/utils"
import { usePaginatedQuery } from "convex/react"
import { formatDistanceToNow } from "date-fns"
import { useAtomValue, useSetAtom } from "jotai/react"
import { ArrowRightIcon, ArrowUpIcon, CheckIcon, CornerUpLeftIcon, ListIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { statusFiltersAtom } from "../../atoms"
import { useInfiniteScroll } from "@workspace/ui/hooks/use-infinite-scroll"
import {InfiniteScrollTrigger} from "@workspace/ui/components/infinite-scroll-trigger"
import { Skeleton } from "@workspace/ui/components/skeleton"


export const ConversationPanel = () => {
    const statusFilter = useAtomValue(statusFiltersAtom);
    const setStatusFilter = useSetAtom(statusFiltersAtom);

    const pathname = usePathname();
    const conversations = usePaginatedQuery(api.private.conversations.getMany
        ,{
            status: statusFilter === "all" ? undefined : statusFilter,
        },
        {
            initialNumItems: 10,
        }
    );

    const {
        topElementRef,isLoadingFirstPage,isLoadingMore,canLoadMore,handleLoadMore
    } = useInfiniteScroll({
        status: conversations.status,
        loadMore: conversations.loadMore,
        loadSize: 10,
    })
    return(
        <div className="flex w-full flex-col h-full bg-background text-sidebar-foreground">
            <div className="flex flex-col gap-3.5 border-b p-2">
                <Select
                defaultValue="all"
                onValueChange={(value) => setStatusFilter(value as "all" | "unresolved" | "escalated" | "resolved")}
                value={statusFilter}
                >
                    <SelectTrigger className="h-8 border-none px-1.5 shadow-none ring-0 hover:bg-accent hover:text-accent-foreground focus-visible:ring-0">
                        <SelectValue placeholder=" Filter" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">
                            <div className="flex gap-2 items-center">
                                <ListIcon className="size-4" />
                                <span>All conversations</span>
                            </div>
                        </SelectItem>

                        <SelectItem value="unresolved">
                            <div className="flex gap-2 items-center">
                                <ArrowRightIcon className="size-4" />
                                <span>Unresolved</span>
                            </div>
                        </SelectItem>

                        <SelectItem value="escalated">
                            <div className="flex gap-2 items-center">
                                <ArrowUpIcon className="size-4" />
                                <span>Escalated</span>
                            </div>
                        </SelectItem>

                        <SelectItem value="resolved">
                            <div className="flex gap-2 items-center">
                                <CheckIcon className="size-4" />
                                <span>Resolved</span>
                            </div>
                        </SelectItem>
                        
                    </SelectContent>
                </Select>
            </div>
            {isLoadingFirstPage ? (
                <SkeletonConversations/>
            ):(

            

        <ScrollArea className="max-h-[calc(100vh-53px)]">
            <div className="flex w-full flex-1 flex-col text-sm">
                {conversations.results.map((conversation) => {
                    const isLastMessageFromOperator = conversation.lastMessage?.message?.role !== "user";

                    const country = getCountryFromTimeZone(
                        conversation.contactSession?.metadata?.timezone
                    );

                    const countryFlag = country?.code ? getCountryFlagUrl(country.code ) : undefined; 
                    return(
                        <Link key={conversation._id} href={`/conversations/${conversation._id}`}
                        className={cn("relative flex cursor-pointer items-start gap-3 border-b p-4 py-5 text-sm leading-tight hover:bg-accent hover:text-accent-foreground",pathname === `/conversations/${conversation._id}` && "bg-accent text-accent-foreground")}
                        >
                            <div className={cn("-translate-y-1/2 absolute top-1/2 left-0 h-[64%] w-1 rounded-r-full bg-neutral-300 opacity-0 transition-opacity",pathname === `/conversations/${conversation._id}` && "opacity-100")} />
                            
                            <DicebearAvatar 
                            seed={conversation.contactSession._id}
                            badgeImageUrl={countryFlag}
                            size={40}
                            className="shrink-0"
                            />

                            <div className="flex-1">
                                <div className="flex w-full items-center gap-2">
                                    <span className="truncate font-bold">
                                        {conversation.contactSession.name }
                                    </span>
                                    <span className="ml-auto shrink-0 text-muted-foreground text-xs">
                                        {formatDistanceToNow(conversation._creationTime)}
                                    </span>
                                </div>
                                <div className="mt-1 flex items-center justify-between gap-2">
                                    <div className="flex w-0 grow items-center gap-1">
                                        {isLastMessageFromOperator && (
                                            <CornerUpLeftIcon className="size-3 shrink-0 text-muted"/>
                                        )}
                                        <span
                                        className={cn("line-clamp-1 text-muted-foreground text-xs",
                                            !isLastMessageFromOperator && "font-bold text-black"
                                        )}
                                        >{conversation.lastMessage?.text}
                                        </span>
                                    </div>
                                    <ConversationStatusIcon status={conversation.status} />
                                </div>
                            </div>
                            
                        </Link>
                    )
                })}
                <InfiniteScrollTrigger
                    ref={topElementRef}
                    isLoadingMore={isLoadingMore}
                    canLoadMore={canLoadMore}
                    onLoadMore={handleLoadMore}
                />
            </div>
        </ScrollArea>  
        )}
        </div>
    )
}


export const SkeletonConversations = () => {
    return(
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto">
            <div className="relative flex w-full min-w-0 flex-col p-2">
                <div className="w-full space-y-2">
                    {Array.from({ length: 5 }).map((_, index) => (
                        <div className="flex items-center gap-3 rounded-lg p-4"
                        key={index}
                        >
                            <Skeleton className="h-10 w-10 shrink-0 rounded-full"/>
                            <div className="min-h0 flex-1">
                                <div className="flex w-full items-center gap-2">
                                    <Skeleton className="h-4 w-24"/>
                                    <Skeleton className="h-3 w-12 ml-auto shrink-0"/>
                                </div>
                                <div className="mt-2">
                                    <Skeleton className="h-3 w-full"/>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>  
        </div>
    )
} 