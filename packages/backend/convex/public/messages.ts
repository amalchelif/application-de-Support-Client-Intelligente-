import { ConvexError, v } from "convex/values";
import { action, query } from "../_generated/server";
import { components, internal } from "../_generated/api";
import { supportAgent } from "../system/ai/agents/supportAgent";
import { paginationOptsValidator } from "convex/server";
import { escalatedConversation } from "../system/ai/tools/escalatedConversation";
import { resolveConversation } from "../system/ai/tools/resolveConversation";
import { saveMessage } from "@convex-dev/agent";
import { rag } from "../system/ai/rag";
import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";

const MAX_GROUNDED_CONTEXT_CHARS = 3000;
const VOICE_PRIMARY_MODEL = "openai/gpt-oss-120b";
const VOICE_FALLBACK_MODEL = "llama-3.1-8b-instant";
const VOICE_MAX_OUTPUT_TOKENS = 80;
const VOICE_MAX_CONTEXT_CHARS = 900;
const SOCIAL_PRIMARY_MODEL = "llama-3.1-8b-instant";
const SOCIAL_FALLBACK_MODEL = "llama3-70b-8192";
const SOCIAL_MAX_OUTPUT_TOKENS = 64;
const SOCIAL_TIMEOUT_MS = 9000;

function normalizePrompt(prompt: string): string {
    return prompt.toLowerCase().replace(/\s+/g, " ").trim();
}

function wantsHuman(prompt: string): boolean {
    const value = normalizePrompt(prompt);
    return /\b(human|operator|agent|person|representative)\b/.test(value);
}

function wantsResolve(prompt: string): boolean {
    const value = normalizePrompt(prompt);
    if (value.length <= 24 && /^(thanks?|thank you|ok|okay|kk|bye|goodbye|done|fixed|resolved)$/.test(value)) {
        return true;
    }
    return /\b(bye|goodbye|close (the )?(ticket|chat|conversation)|resolved|fixed|done|no thanks|that'?s all|thank you)\b/.test(value);
}

function capContext(contextText: string): string {
    const trimmed = contextText.trim();
    if (trimmed.length <= MAX_GROUNDED_CONTEXT_CHARS) {
        return trimmed;
    }
    return `${trimmed.slice(0, MAX_GROUNDED_CONTEXT_CHARS)}\n...[truncated]`;
}

function buildCatalogContext(products: Array<{
    name: string;
    sku?: string;
    stock: number;
    price?: number;
    currency?: string;
    status?: string;
}>): string {
    if (!products.length) return "";

    return products
        .map((product) => {
            const priceLabel =
                product.price !== undefined
                    ? `${product.price}${product.currency ? ` ${product.currency}` : ""}`
                    : "n/a";
            return `- ${product.name}${product.sku ? ` (SKU: ${product.sku})` : ""}: stock=${product.stock}, price=${priceLabel}, status=${product.status ?? "n/a"}`;
        })
        .join("\n");
}

function buildGroundedPrompt(userPrompt: string, contextText: string): string {
    const safeContext = capContext(contextText);
    if (!safeContext) {
        return userPrompt;
    }

    return [
        "Use the knowledge base context below to answer the user.",
        "If context is relevant, prioritize it.",
        "If context is insufficient, answer briefly and state what is missing.",
        "When a user asks for a specific product model or variant (storage, color, size), stay within that same product family.",
        "If that exact variant is unavailable, clearly say it is unavailable.",
        "Do not suggest unrelated product categories unless the user explicitly asks for alternatives.",
        "",
        "Knowledge Base Context:",
        safeContext,
        "",
        "User Question:",
        userPrompt,
    ].join("\n");
}

const VOICE_OUTPUT_STYLE = [
    "You are replying in a live phone call. The user will hear this spoken aloud.",
    "Answer in natural conversational sentences only.",
    "Do not use markdown, asterisks, bullet lists, or read out field labels like a spreadsheet.",
    "Keep answers very short: one to three concise sentences.",
    "Only list products the user asked for; avoid long catalogs unless explicitly requested.",
    "For tickets, orders, or tabular facts: give a short summary (who, what, status, next step) in at most three sentences unless the user explicitly asks for every detail.",
    "If the knowledge context looks like raw rows or CSV, translate it into plain speech, not a verbatim dump.",
    "Keep the reply brief enough to say in under 30 seconds.",
].join(" ");

function buildVoiceGroundedPrompt(userPrompt: string, contextText: string): string {
    const trimmed = contextText.trim();
    const compactContext =
        trimmed.length <= VOICE_MAX_CONTEXT_CHARS
            ? trimmed
            : `${trimmed.slice(0, VOICE_MAX_CONTEXT_CHARS)}\n...[truncated]`;

    const base = buildGroundedPrompt(userPrompt, compactContext);
    return [VOICE_OUTPUT_STYLE, "", base].join("\n");
}

async function generateVoiceText(prompt: string) {
    try {
        return await generateText({
            model: groq(VOICE_PRIMARY_MODEL),
            prompt,
            maxOutputTokens: VOICE_MAX_OUTPUT_TOKENS,
        });
    } catch {
        return await generateText({
            model: groq(VOICE_FALLBACK_MODEL),
            prompt,
            maxOutputTokens: VOICE_MAX_OUTPUT_TOKENS,
        });
    }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    return await new Promise<T>((resolve, reject) => {
        const timeout = setTimeout(() => {
            reject(new Error(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);

        promise
            .then((value) => {
                clearTimeout(timeout);
                resolve(value);
            })
            .catch((error) => {
                clearTimeout(timeout);
                reject(error);
            });
    });
}

async function generateSocialText(prompt: string) {
    try {
        return await withTimeout(
            generateText({
                model: groq(SOCIAL_PRIMARY_MODEL),
                prompt,
                maxOutputTokens: SOCIAL_MAX_OUTPUT_TOKENS,
            }),
            SOCIAL_TIMEOUT_MS,
            "social_primary_model",
        );
    } catch {
        return await withTimeout(
            generateText({
                model: groq(SOCIAL_FALLBACK_MODEL),
                prompt,
                maxOutputTokens: SOCIAL_MAX_OUTPUT_TOKENS,
            }),
            SOCIAL_TIMEOUT_MS,
            "social_fallback_model",
        );
    }
}

export const answerForVoice = action({
    args: {
        prompt: v.string(),
        contactSessionId: v.id("contactSession"),
    },
    handler: async (ctx, args) => {
        const contactSession = await ctx.runQuery(
            internal.system.contactSession.getOne,
            { contactSessionId: args.contactSessionId },
        );

        if (!contactSession || contactSession.expiresAt < Date.now()) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "Contact session expired or not found",
            });
        }

        let contextText = "";
        try {
            const ragSearch = await rag.search(ctx, {
                namespace: contactSession.organizationId,
                query: args.prompt,
                limit: 1,
            });
            contextText = ragSearch.text ?? "";
        } catch (_error) {
            contextText = "";
        }

        try {
            const catalogProducts = await ctx.runQuery((internal as any).private.catalogSync.searchByQuery, {
                organizationId: contactSession.organizationId,
                query: args.prompt,
                limit: 2,
            });
            const catalogContext = buildCatalogContext(catalogProducts ?? []);
            if (catalogContext) {
                contextText = `${contextText}\n\nCatalog Context:\n${catalogContext}`.trim();
            }
        } catch {
            // Keep voice path resilient if catalog context query fails.
        }

        const groundedPrompt = buildVoiceGroundedPrompt(args.prompt, contextText);
        const result = await generateVoiceText(groundedPrompt);

        return {
            answer: result.text.trim(),
        };
    },
});

export const answerForSocial = action({
    args: {
        prompt: v.string(),
        organizationId: v.string(),
    },
    handler: async (ctx, args) => {
        let contextText = "";
        try {
            const ragSearch = await rag.search(ctx, {
                namespace: args.organizationId,
                query: args.prompt,
                limit: 1,
            });
            contextText = ragSearch.text ?? "";
        } catch (_error) {
            contextText = "";
        }

        try {
            const catalogProducts = await ctx.runQuery((internal as any).private.catalogSync.searchByQuery, {
                organizationId: args.organizationId,
                query: args.prompt,
                limit: 2,
            });
            const catalogContext = buildCatalogContext(catalogProducts ?? []);
            if (catalogContext) {
                contextText = `${contextText}\n\nCatalog Context:\n${catalogContext}`.trim();
            }
        } catch {
            // Keep social path resilient if catalog context query fails.
        }

        const groundedPrompt = buildVoiceGroundedPrompt(args.prompt, contextText);
        const result = await generateSocialText(groundedPrompt);

        return {
            answer: result.text.trim(),
        };
    },
});

export const createVoiceTurn = action({
    args: {
        prompt: v.string(),
        threadId: v.string(),
        contactSessionId: v.id("contactSession"),
    },
    handler: async (ctx, args) => {
        const contactSession = await ctx.runQuery(
            internal.system.contactSession.getOne,
            { contactSessionId: args.contactSessionId },
        );

        if (!contactSession || contactSession.expiresAt < Date.now()) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "Contact session expired or not found",
            });
        }

        const conversation = await ctx.runQuery(
            internal.system.conversation.getThreadId,
            { threadId: args.threadId },
        );

        if (!conversation) {
            throw new ConvexError({
                code: "NOT_FOUND",
                message: "Conversation not found",
            });
        }

        if (conversation.status === "resolved") {
            throw new ConvexError({
                code: "BAD_REQUEST",
                message: "resolved conversation",
            });
        }

        if (conversation.status === "escalated") {
            throw new ConvexError({
                code: "BAD_REQUEST",
                message: "escalated conversation",
            });
        }

        let contextText = "";
        try {
            const ragSearch = await rag.search(ctx, {
                namespace: contactSession.organizationId,
                query: args.prompt,
                limit: 1,
            });
            contextText = ragSearch.text ?? "";
        } catch (_error) {
            contextText = "";
        }

        try {
            const catalogProducts = await ctx.runQuery((internal as any).private.catalogSync.searchByQuery, {
                organizationId: contactSession.organizationId,
                query: args.prompt,
                limit: 2,
            });
            const catalogContext = buildCatalogContext(catalogProducts ?? []);
            if (catalogContext) {
                contextText = `${contextText}\n\nCatalog Context:\n${catalogContext}`.trim();
            }
        } catch {
            // Keep voice path resilient if catalog context query fails.
        }

        const groundedPrompt = buildVoiceGroundedPrompt(args.prompt, contextText);
        const result = await generateVoiceText(groundedPrompt);

        const answer = result.text.trim();

        await saveMessage(ctx, components.agent, {
            threadId: args.threadId,
            prompt: args.prompt,
        });

        if (answer) {
            await saveMessage(ctx, components.agent, {
                threadId: args.threadId,
                message: {
                    role: "assistant",
                    content: answer,
                },
            });
        }

        return { answer };
    },
});

export const create= action({
    args:{
        prompt: v.string(),
        threadId: v.string(),
        contactSessionId: v.id("contactSession"),
    },
    handler: async (ctx, args)=>{
        const contactSession = await ctx.runQuery(
            internal.system.contactSession.getOne,
            {
                contactSessionId: args.contactSessionId,
            }
        );

        if(!contactSession || contactSession.expiresAt < Date.now()){
            throw new ConvexError({
                code :"UNAUTHORIZED",
                message: "Contact session expired or not found",
            })
        } 

        const converstaion = await ctx.runQuery(
            internal.system.conversation.getThreadId,
            {
                threadId: args.threadId,
            }
        );

        if(!converstaion){
            throw new ConvexError({
                code :"NOT_FOUND",
                message: "Conversation not found",
            })
        }

        if(converstaion.status === "resolved"){
            throw new ConvexError({
                code :"BAD_REQUEST",
                message: " resolved conversation",
            })
        }

        if (wantsResolve(args.prompt)) {
            await saveMessage(ctx, components.agent, {
                threadId: args.threadId,
                prompt: args.prompt,
            });

            await ctx.runMutation(internal.system.conversation.resolve, {
                threadId: args.threadId,
            });

            await saveMessage(ctx, components.agent, {
                threadId: args.threadId,
                message: {
                    role: "assistant",
                    content: "Conversation resolved. If you need anything else, start a new chat anytime.",
                },
            });

            return;
        }

        if (wantsHuman(args.prompt)) {
            await saveMessage(ctx, components.agent, {
                threadId: args.threadId,
                prompt: args.prompt,
            });

            await ctx.runMutation(internal.system.conversation.escalated, {
                threadId: args.threadId,
            });

            await saveMessage(ctx, components.agent, {
                threadId: args.threadId,
                message: {
                    role: "assistant",
                    content: "Conversation escalated to a human operator.",
                },
            });

            return;
        }

        const shouldTriggerAgent = converstaion.status === "unresolved" ;

        if(shouldTriggerAgent){
            let groundedPrompt = args.prompt;
            try {
                const ragSearch = await rag.search(ctx, {
                    namespace: contactSession.organizationId,
                    query: args.prompt,
                    limit: 3,
                });
                let mergedContext = ragSearch.text ?? "";

                try {
                    const catalogProducts = await ctx.runQuery((internal as any).private.catalogSync.searchByQuery, {
                        organizationId: contactSession.organizationId,
                        query: args.prompt,
                        limit: 5,
                    });
                    const catalogContext = buildCatalogContext(catalogProducts ?? []);
                    if (catalogContext) {
                        mergedContext = `${mergedContext}\n\nCatalog Context:\n${catalogContext}`.trim();
                    }
                } catch {
                    // Continue without catalog context if query fails.
                }

                groundedPrompt = buildGroundedPrompt(args.prompt, mergedContext);
            } catch (_error) {
                groundedPrompt = args.prompt;
            }

            try {
                await supportAgent.generateText(
                    ctx,
                    {threadId: args.threadId},
                    {
                        prompt: groundedPrompt,
                        tools:{
                            escalatedConversation,
                            resolveConversation
                        }
                    }
                );
            } catch (error) {
                const message = error instanceof Error ? error.message.toLowerCase() : "";
                const isTokenLimit =
                    message.includes("request too large") ||
                    message.includes("tokens per minute") ||
                    message.includes("tpm");

                if (!isTokenLimit) {
                    throw error;
                }

                await saveMessage(ctx, components.agent, {
                    threadId: args.threadId,
                    prompt: args.prompt,
                });

                await ctx.runMutation(internal.system.conversation.escalated, {
                    threadId: args.threadId,
                });

                await saveMessage(ctx, components.agent, {
                    threadId: args.threadId,
                    message: {
                        role: "assistant",
                        content: "I have escalated this chat to a human agent due to system limits. Please continue here and a human will reply shortly.",
                    },
                });
            }
        }else{
        await saveMessage(ctx, components.agent,{
            threadId: args.threadId,
            prompt: args.prompt,
            
        })

    }
    }
})


export const getMany = query({
    args:{
        threadId: v.string(),
        paginationOpts: paginationOptsValidator,
        contactSessionId: v.id("contactSession"),
    },
handler: async (ctx, args)=>{
    const contactSession = await ctx.db.get(args.contactSessionId);

    if(!contactSession || contactSession.expiresAt < Date.now()){
        throw new ConvexError({
            code :"UNAUTHORIZED",
            message: "Contact session expired or not found",
        })
    }

    const paginated = await supportAgent.listMessages(ctx, {
        threadId: args.threadId,
        paginationOpts: args.paginationOpts,
    });

    return paginated;
}
})