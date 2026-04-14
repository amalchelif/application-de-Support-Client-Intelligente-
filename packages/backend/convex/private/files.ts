import { ConvexError, v } from "convex/values";
import { action, internalAction, internalMutation, internalQuery, query } from "../_generated/server";
import { rag } from "../system/ai/rag";
import { internal } from "../_generated/api";
import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";

const ragStatusValidator = v.union(
    v.literal("pending"),
    v.literal("ready"),
    v.literal("replaced"),
);

const MAX_RECONCILE_BATCH = 50;

type RagStatus = "pending" | "ready" | "replaced";

function getErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message) {
        return error.message;
    }

    try {
        return JSON.stringify(error);
    } catch {
        return String(error);
    }
}

async function patchKnowledgeFilesByEntryId(
    ctx: { db: any },
    args: {
        organizationId: string;
        ragEntryId: string;
        ragStatus: RagStatus;
    },
) {
    const files = await ctx.db
        .query("knowledgeFiles")
        .withIndex("by_organizationId_and_ragEntryId", (q: any) =>
            q.eq("organizationId", args.organizationId).eq("ragEntryId", args.ragEntryId),
        )
        .collect();

    let updated = 0;
    for (const file of files) {
        if (file.ragStatus === args.ragStatus) {
            continue;
        }

        await ctx.db.patch(file._id, {
            ragStatus: args.ragStatus,
        });
        updated += 1;
    }

    return updated;
}

export const onKnowledgeFileIndexComplete = rag.defineOnComplete(async (ctx, args) => {
    if (args.error) {
        console.error("RAG indexing finished with an error", {
            organizationId: args.namespace.namespace,
            entryId: args.entry.entryId,
            error: args.error,
        });
    }

    await patchKnowledgeFilesByEntryId(ctx, {
        organizationId: args.namespace.namespace,
        ragEntryId: args.entry.entryId,
        ragStatus: args.entry.status,
    });
});

export const insertKnowledgeFile = internalMutation({
    args: {
        organizationId: v.string(),
        filename: v.string(),
        mimetype: v.string(),
        storageId: v.id("_storage"),
        category: v.optional(v.string()),
        ragEntryId: v.string(),
        ragStatus: ragStatusValidator,
    },
    handler: async (ctx, args) => {
        return ctx.db.insert("knowledgeFiles", args);
    },
});

export const patchKnowledgeFileRagStatusByEntry = internalMutation({
    args: {
        organizationId: v.string(),
        ragEntryId: v.string(),
        ragStatus: ragStatusValidator,
    },
    handler: async (ctx, args) => {
        const updated = await patchKnowledgeFilesByEntryId(ctx, args);
        return { updated };
    },
});

export const patchKnowledgeFileRagStatusById = internalMutation({
    args: {
        fileId: v.id("knowledgeFiles"),
        ragStatus: ragStatusValidator,
    },
    handler: async (ctx, args) => {
        const file = await ctx.db.get(args.fileId);
        if (!file || file.ragStatus === args.ragStatus) {
            return { updated: false };
        }

        await ctx.db.patch(args.fileId, {
            ragStatus: args.ragStatus,
        });

        return { updated: true };
    },
});

export const getPendingKnowledgeFiles = internalQuery({
    args: {
        limit: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        const limit = Math.max(1, Math.min(args.limit ?? 25, MAX_RECONCILE_BATCH));

        return await ctx.db
            .query("knowledgeFiles")
            .withIndex("by_ragStatus", (q) => q.eq("ragStatus", "pending"))
            .order("asc")
            .take(limit);
    },
});

export const deleteKnowledgeFile = internalMutation({
    args: {
        fileId: v.id("knowledgeFiles"),
    },
    handler: async (ctx, args) => {
        await ctx.db.delete(args.fileId);
    },
});

export const getMany = query({
    args: {},
    handler: async (ctx) => {
        const idnetity = await ctx.auth.getUserIdentity();
        if (!idnetity) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must be authenticated to access files",
            });
        }

        const orgId = idnetity.orgId as string;
        if (!orgId) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must belong to an organization to access files",
            });
        }

        return await ctx.db
            .query("knowledgeFiles")
            .withIndex("by_organizationId", (q) => q.eq("organizationId", orgId))
            .order("desc")
            .take(50);
    },
});

export const listByOrganizationInternal = internalQuery({
    args: {
        organizationId: v.string(),
        limit: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        const limit = Math.max(1, Math.min(args.limit ?? 25, 100));

        return await ctx.db
            .query("knowledgeFiles")
            .withIndex("by_organizationId", (q) => q.eq("organizationId", args.organizationId))
            .order("desc")
            .take(limit);
    },
});

export const searchKnowledge = action({
    args: {
        query: v.string(),
        limit: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        const idnetity = await ctx.auth.getUserIdentity();
        if (!idnetity) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must be authenticated to search knowledge",
            });
        }

        const orgId = idnetity.orgId as string;
        if (!orgId) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must belong to an organization to search knowledge",
            });
        }

        const billingAccess = await ctx.runQuery((internal as any).private.billingStore.getAccessByOrganizationId, {
            organizationId: orgId,
        });

        if (!billingAccess?.isPro) {
            throw new ConvexError({
                code: "PAYWALLED",
                message: "Knowledge base search test is available on the Pro plan. Upgrade in Plans & Billing.",
            });
        }

        const runSearch = async (searchType?: "text") => {
            return await rag.search(ctx, {
                namespace: orgId,
                query: args.query,
                limit: args.limit ?? 5,
                ...(searchType ? { searchType } : {}),
            });
        };

        let retrievalErrorMessage = "";
        let searchResult: Awaited<ReturnType<typeof runSearch>>;
        try {
            searchResult = await runSearch();
        } catch (vectorError) {
            console.error("Vector search failed, retrying with text-only mode", {
                organizationId: orgId,
                error: getErrorMessage(vectorError),
            });

            try {
                searchResult = await runSearch("text");
            } catch (textError) {
                retrievalErrorMessage = getErrorMessage(textError);
                console.error("Text fallback search failed", {
                    organizationId: orgId,
                    error: retrievalErrorMessage,
                });

                searchResult = {
                    text: "",
                    results: [],
                    entries: [],
                    usage: { tokens: 0 },
                } as Awaited<ReturnType<typeof runSearch>>;
            }
        }

        let contextText = searchResult.text?.trim() ?? "";
        if (!contextText) {
            try {
                const fallback = await ctx.runAction((internal as any).private.filesUpload.searchFallbackInStoredFiles, {
                    organizationId: orgId,
                    query: args.query,
                    limit: 20,
                });

                contextText = fallback?.contextText?.trim() ?? "";
            } catch (fallbackError) {
                if (!retrievalErrorMessage) {
                    retrievalErrorMessage = getErrorMessage(fallbackError);
                }

                console.error("Storage fallback search failed", {
                    organizationId: orgId,
                    error: getErrorMessage(fallbackError),
                });
            }
        }

        if (!contextText) {
            if (retrievalErrorMessage) {
                return {
                    text: `Retrieval is currently unavailable. Root cause: ${retrievalErrorMessage.slice(0, 180)}`,
                };
            }

            return {
                text: "No relevant context found in indexed files.",
            };
        }

        try {
            const answer = await generateText({
                model: groq("openai/gpt-oss-120b"),
                prompt: [
                    "Answer the user question using only the provided knowledge-base context.",
                    "Keep it concise and direct (max 5 lines).",
                    "If context is insufficient, say what is missing.",
                    "",
                    `Question: ${args.query}`,
                    "",
                    "Context:",
                    contextText,
                ].join("\n"),
            });

            return {
                text: answer.text.trim() || contextText,
            };
        } catch (_llmError) {
            return {
                text: contextText,
            };
        }
    },
});

export const reconcilePendingKnowledgeFiles = internalAction({
    args: {
        limit: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        const pendingFiles = await ctx.runQuery((internal as any).private.files.getPendingKnowledgeFiles, {
            limit: args.limit,
        });

        let checked = 0;
        let updated = 0;
        let fallbackUpdated = 0;
        let errors = 0;

        for (const file of pendingFiles) {
            checked += 1;

            if (file.ragEntryId.startsWith("fallback:")) {
                const patchResult = await ctx.runMutation(
                    (internal as any).private.files.patchKnowledgeFileRagStatusById,
                    {
                        fileId: file._id,
                        ragStatus: "replaced",
                    },
                );

                if (patchResult.updated) {
                    updated += 1;
                    fallbackUpdated += 1;
                }

                continue;
            }

            try {
                const entry = await rag.getEntry(ctx, {
                    entryId: file.ragEntryId as never,
                });

                if (!entry || entry.status === "pending") {
                    continue;
                }

                const patchResult = await ctx.runMutation(
                    (internal as any).private.files.patchKnowledgeFileRagStatusById,
                    {
                        fileId: file._id,
                        ragStatus: entry.status,
                    },
                );

                if (patchResult.updated) {
                    updated += 1;
                }
            } catch (error) {
                errors += 1;
                console.error("Failed to reconcile knowledge file status", {
                    fileId: file._id,
                    ragEntryId: file.ragEntryId,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        }

        return {
            checked,
            updated,
            fallbackUpdated,
            errors,
        };
    },
});

export const deleteOne = action({
    args: {
        fileId: v.id("knowledgeFiles"),
    },
    handler: async (ctx, args) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must be authenticated to delete knowledge files",
            });
        }

        const orgId = identity.orgId as string;
        if (!orgId) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must belong to an organization to delete knowledge files",
            });
        }

        const billingAccess = await ctx.runQuery((internal as any).private.billingStore.getAccessByOrganizationId, {
            organizationId: orgId,
        });

        if (!billingAccess?.isPro) {
            throw new ConvexError({
                code: "PAYWALLED",
                message: "Knowledge base file management is available on the Pro plan. Upgrade in Plans & Billing.",
            });
        }

        const file = await ctx.runQuery(internal.private.files.getOneById, {
            fileId: args.fileId,
        });

        if (!file) {
            throw new ConvexError({
                code: "NOT_FOUND",
                message: "Knowledge file not found",
            });
        }

        if (file.organizationId !== orgId) {
            throw new ConvexError({
                code: "FORBIDDEN",
                message: "Cannot delete files from another organization",
            });
        }

        if (!file.ragEntryId.startsWith("fallback:")) {
            try {
                await rag.delete(ctx, {
                    entryId: file.ragEntryId as never,
                });
            } catch (_error) {
                // Continue cleanup even if RAG entry deletion fails.
            }
        }

        try {
            await ctx.storage.delete(file.storageId);
        } catch (_error) {
            // Continue cleanup even if blob is already missing.
        }

        await ctx.runMutation(internal.private.files.deleteKnowledgeFile, {
            fileId: args.fileId,
        });

        return { ok: true };
    },
});

export const getOneById = internalQuery({
    args: {
        fileId: v.id("knowledgeFiles"),
    },
    handler: async (ctx, args) => {
        return await ctx.db.get(args.fileId);
    },
});
