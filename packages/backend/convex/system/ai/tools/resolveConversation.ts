import { createTool } from "@convex-dev/agent";
import z from "zod";
import { internal } from "../../../_generated/api";
import { supportAgent } from "../agents/supportAgent";



export const resolveConversation = createTool({
    description: "Crucial tool. ALWAYS call this tool immediately if the user asks to close the chat, says 'accident', 'resolved', 'fixed', 'done', or says goodbye.",
    args: z.object({}),
    handler: async (ctx, args) => {
        if(!ctx.threadId){
            return "Thread ID is required to resolve a conversation.";
        }

        await ctx.runMutation(internal.system.conversation.resolve,{
            threadId: ctx.threadId,
        })

        await supportAgent.saveMessage(ctx,{
            threadId: ctx.threadId,
            message:{
                role: "assistant",
                content: "The conversation resolved.",
            }
        })

        return "Conversation resolved.";
    }
})