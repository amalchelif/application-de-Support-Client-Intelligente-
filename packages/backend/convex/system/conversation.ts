import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";


export const escalated= internalMutation({
    args:{
        threadId: v.string(),
    },
    handler: async (ctx, args)=>{
        const conversation = await ctx.db
        .query("conversations")
        .withIndex("by_threadId", (q) => q.eq("threadId", args.threadId))
        .unique();

    if(!conversation){
        throw new ConvexError({
            code: "not_found",
            message: "Conversation not found",
        })
    }

    await ctx.db.patch(conversation._id, { status: "escalated" });
}
})



export const resolve= internalMutation({
    args:{
        threadId: v.string(),
    },
    handler: async (ctx, args)=>{
        const conversation = await ctx.db
        .query("conversations")
        .withIndex("by_threadId", (q) => q.eq("threadId", args.threadId))
        .unique();

    if(!conversation){
        throw new ConvexError({
            code: "not_found",
            message: "Conversation not found",
        })
    }

    await ctx.db.patch(conversation._id, { status: "resolved" });
}
})


export const getThreadId = internalQuery({
    args:{
        threadId: v.string(),
    },
    handler: async (ctx, args)=>{
        const conversation = await ctx.db
        .query("conversations")
        .withIndex("by_threadId", (q) => q.eq("threadId", args.threadId))
        .unique();

    return conversation;
    },
})