import { ConvexError, v } from "convex/values";
import { action, mutation, query } from "../_generated/server";
import { components } from "../_generated/api";
import { supportAgent } from "../system/ai/agents/supportAgent";
import { paginationOptsValidator } from "convex/server";
import { saveMessage } from "@convex-dev/agent";
import { groq } from "@ai-sdk/groq";
import { generateText } from "ai";


export const enhanceResponse = action({
    args:{
        prompt: v.string(),
        
     },
     handler: async (ctx, args)=>{
       const idnetity = await ctx.auth.getUserIdentity();
       if(!idnetity){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User must be authenticated to access conversations"
        });
       }
        const orgId= idnetity.orgId as string;
       if(!orgId){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User must belong to an organization to access conversations"
        });
       }

       const response = await generateText({
        model: groq("openai/gpt-oss-120b"),
        messages:[
            {
                role: "system",
                content: "You are a helpful assistant that enhances customer support responses to be more detailed, Professional, clear and empathetic while maintaining their intent and key information."
            },
            {
                role: "user",
                content: args.prompt,
            }
        ]
       })

       return response.text;
     }
})


export const create= mutation({
    args:{
        prompt: v.string(),
        conversationId: v.id("conversations"),
      
    },
    handler: async (ctx, args)=>{
        const idnetity = await ctx.auth.getUserIdentity();
       if(!idnetity){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User must be authenticated to access conversations"
        });
       }

       const orgId= idnetity.orgId as string;
       if(!orgId){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User must belong to an organization to access conversations"
        });
       }

        const conversation = await ctx.db.get(args.conversationId);

        if(!conversation){
            throw new ConvexError({
                code :"NOT_FOUND",
                message: "Conversation not found",
            })
        }

        if (conversation.organizationId !== orgId){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User does not have access to this conversation"
        });
       }

        if(conversation.status === "resolved"){
            throw new ConvexError({
                code :"BAD_REQUEST",
                message: " resolved conversation",
            })
        }

        if(conversation.status === "unresolved"){
            await ctx.db.patch(args.conversationId, {
                status: "escalated"
            })
        }

        await saveMessage(ctx , components.agent, {
            threadId: conversation.threadId,
            agentName: idnetity.familyName ,
            message:{
                role :"assistant",
                content: args.prompt,
            }
        })
    }
})


export const getMany = query({
    args:{
        threadId: v.string(),
        paginationOpts: paginationOptsValidator,
       
    },
handler: async (ctx, args)=>{
     const idnetity = await ctx.auth.getUserIdentity();
       if(!idnetity){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User must be authenticated to access conversations"
        });
       }

       const orgId= idnetity.orgId as string;
       if(!orgId){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User must belong to an organization to access conversations"
        });
       }

       const conversation = await ctx.db.query("conversations").withIndex("by_threadId", (q) => q.eq("threadId", args.threadId)).unique();

       if(!conversation){
        throw new ConvexError({
            code : "NOT_FOUND",
            message: "Conversation not found"
        });
       }

       if (conversation.organizationId !== orgId){
        throw new ConvexError({
            code : "UNAUTHORIZED",
            message: "User does not have access to this conversation"
        });
       }
    const paginated = await supportAgent.listMessages(ctx, {
        threadId: args.threadId,
        paginationOpts: args.paginationOpts,
    });

    return paginated;
}
})

