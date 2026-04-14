"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import{z} from "zod";
import {useThreadMessages, toUIMessages} from "@convex-dev/agent/react";
import { Button } from "@workspace/ui/components/button";
import { WidgetHeader } from "../components/widget-header";
import { ArrowLeftIcon, MenuIcon } from "lucide-react";
import {
  contactSessionIdAtomFamily,
  conversationIdAtom,
  organizationIdAtom,
  screenAtom,
  widgetSettingsAtom,
} from "../../atoms/widget-atoms";
import { useAtomValue, useSetAtom } from "jotai";
import { useAction, useQuery } from "convex/react";
import { api } from "@workspace/backend/_generated/api";
import { useForm } from "react-hook-form";
import { AIConversation, AIConversationContent } from "@workspace/ui/components/ai/conversation";
import { AIMessage, AIMessageContent } from "@workspace/ui/components/ai/message";
import { AIResponse } from "@workspace/ui/components/ai/response";
import { Form, FormField } from "@workspace/ui/components/form";
import { AIInput, AIInputSubmit, AIInputTextarea, AIInputToolbar, AIInputTools } from "@workspace/ui/components/ai/input";
import { useInfiniteScroll } from "@workspace/ui/hooks/use-infinite-scroll";
import { InfiniteScrollTrigger } from "@workspace/ui/components/infinite-scroll-trigger";
import { DicebearAvatar } from "@workspace/ui/components/dicebear-avatar";

const formSchema = z.object({
    message: z.string().min(1, "Message is required"),
});

function sanitizeVisibleMessage(text: string, role: "user" | "assistant"): string {
  if (role !== "user") return text;

  const marker = "User Question:";
  if (text.includes("Use the knowledge base context below") && text.includes(marker)) {
    return text.split(marker).pop()?.trim() || text;
  }

  return text;
}

export const WidgetChatScreen = () => {
  const setScreen = useSetAtom(screenAtom);
  const setConversationId = useSetAtom(conversationIdAtom);

  const conversationId = useAtomValue(conversationIdAtom);
  const organizationId = useAtomValue(organizationIdAtom);
  const widgetSettings = useAtomValue(widgetSettingsAtom);
  const contactSessionId = useAtomValue(
    contactSessionIdAtomFamily(organizationId || ""),
  );

   const onBack = ()=>{
    setConversationId(null);
    setScreen("selection");
  }

  const conversation = useQuery(
    api.public.conversations.getOne,
    conversationId && contactSessionId
      ? {
          conversationId,
          contactSessionId,
        }
      : "skip",
  );

 
  const shouldFetchMessages = conversation?.threadId && contactSessionId;

  const messagesArgs = shouldFetchMessages
    ? {
        threadId: conversation.threadId,
        contactSessionId,
      }
    : "skip";

  const messages = useThreadMessages(
    api.public.messages.getMany,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    messagesArgs as any,
    { initialNumItems: 10 },
  );


  const {topElementRef, handleLoadMore, canLoadMore, isLoadingMore}= useInfiniteScroll({
    status: messages.status,
    loadMore: messages.loadMore,
    loadSize: 10,
  })


    const form = useForm<z.infer<typeof formSchema>>({
      resolver: zodResolver(formSchema),
      defaultValues:{
        message: "",
      },
    });

  const uiMessages = toUIMessages(messages.results ?? []);
  const draftMessage = form.watch("message") ?? "";
  const shouldShowSuggestions =
    widgetSettings.chatSuggestions.length > 0 &&
    uiMessages.length === 0 &&
    draftMessage.trim().length === 0;

  const createMessage = useAction(api.public.messages.create);
  const isChatClosed = conversation?.status === "resolved";

  const onSubmit = async (values: z.infer<typeof formSchema>)=>{
    if(!conversation || !contactSessionId || isChatClosed){
      return;
    }
    form.reset();

    await createMessage({
        threadId: conversation.threadId,
        prompt: values.message,
        contactSessionId: contactSessionId!,
     })
  };

  const onSubmitSuggestion = async (message: string) => {
    if (!message.trim()) return;
    await onSubmit({ message });
  };

 

  return (
    <>
      <WidgetHeader className="flex items-center justify-between">
        <div className="flex items-center gap-x-2">
          <Button size="icon" variant="ghost" onClick={onBack}>
            <ArrowLeftIcon />
          </Button>
          <p>Chat</p>
        </div>
        <Button variant="ghost" size="icon">
          <MenuIcon />
        </Button>
      </WidgetHeader>


      <AIConversation className="min-h-0">
        <AIConversationContent>
          <InfiniteScrollTrigger
            canLoadMore={canLoadMore}
            isLoadingMore={isLoadingMore}
            onLoadMore={handleLoadMore}
            ref={topElementRef}
          />
          {uiMessages?.map((message) => {
            const textContent = message.parts
              .filter((part): part is { type: "text"; text: string } => part.type === "text")
              .map((part) => part.text)
              .join("");
            const visibleText = sanitizeVisibleMessage(
              textContent,
              message.role === "user" ? "user" : "assistant",
            );

            return (
              <AIMessage
                from={message.role === "user" ? "user" : "assistant"}
                key={message.id}
              >
                <AIMessageContent>
                  <AIResponse>{visibleText}</AIResponse>
                </AIMessageContent>
                {message.role === "assistant" && (
                  <DicebearAvatar 
                    imageUrl="/logo.svg"
                    seed="assistant"
                    size={32}
                  />
                )}
              </AIMessage>
            );
          })}
        </AIConversationContent>
      </AIConversation>

      {shouldShowSuggestions ? (
        <div className="flex flex-wrap gap-2 px-3 pb-2">
          {widgetSettings.chatSuggestions.map((suggestion, index) => (
            <Button
              key={`${suggestion}-${index}`}
              type="button"
              variant="outline"
              size="sm"
              disabled={isChatClosed}
              onClick={() => {
                void onSubmitSuggestion(suggestion);
              }}
            >
              {suggestion}
            </Button>
          ))}
        </div>
      ) : null}

      {conversation?.status === "escalated" ? (
        <div className="px-3 pb-2 text-xs text-muted-foreground">
          This conversation is escalated to a human agent. You can keep sending updates while bot replies are paused.
        </div>
      ) : null}

          <Form {...form}>
            <AIInput
            className="rounded-none border-x-0 border-b-0"
            onSubmit={form.handleSubmit(onSubmit)}
            >
              <FormField
              control={form.control}
              disabled={isChatClosed}
              name="message"
              render={({ field })=>(
                <AIInputTextarea
                disabled={isChatClosed}
                onChange={field.onChange}
                onKeyDown={(e) =>{
                  if(e.key ==="Enter" && !e.shiftKey){
                    e.preventDefault();
                    form.handleSubmit(onSubmit)();
                  }
                }}
                placeholder={
                  isChatClosed
                    ? "Conversation resolved"
                    : "Type your message here..."
                }
                value={field.value}
                />
              )}
              />

             <AIInputToolbar>
               <AIInputTools/>
               <AIInputSubmit
               disabled={isChatClosed || !form.formState.isValid}
                status="ready"
                type="submit"
               />
             </AIInputToolbar>
            </AIInput>

          </Form>
    </>
  );
};
