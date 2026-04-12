import { createTool } from "@convex-dev/agent";
import z from "zod";
import { internal } from "../../../_generated/api";
import { supportAgent } from "../agents/supportAgent";



export const escalatedConversation = createTool({
    description: "Crucial tool. ALWAYS call this tool immediately if the user mentions 'human', 'operator', 'agent', or expresses ANY frustration, anger, or explicitly demands to talk to a person.",
    args: z.object({}),
    handler: async (ctx) => {
        if(!ctx.threadId){
            return "Thread ID is required to escalate a conversation.";
        }

        await ctx.runMutation(internal.system.conversation.escalated,{
            threadId: ctx.threadId,
        })

        await supportAgent.saveMessage(ctx,{
            threadId: ctx.threadId,
            message:{
                role: "assistant",
                content: "Conversation escalated to a human operator.",
            }
        })

        return "Conversation escalated to a human operator.";
    }
})