"use node";

import { ConvexError, v } from "convex/values";
import { action, internalAction } from "../_generated/server";
import { InferenceClient } from "@huggingface/inference";
// @ts-ignore - subpath has no distributed type declarations in some TS project contexts.
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import {
    contentHashFromArrayBuffer,
    guessMimeTypeFromContents,
    guessMimeTypeFromExtension,
} from "@convex-dev/rag";
import * as XLSX from "xlsx";
import { internal } from "../_generated/api";
import { rag } from "../system/ai/rag";
import type { Id } from "../_generated/dataModel";

type UploadActionContext = {
    storage: {
        getUrl: (storageId: Id<"_storage">) => Promise<string | null>;
        get: (storageId: Id<"_storage">) => Promise<Blob | null>;
    };
};

const MAX_STORAGE_FALLBACK_FILES = 20;

function tokenizeSearchTerms(value: string): string[] {
    return value
        .toLowerCase()
        .split(/[^a-z0-9]+/g)
        .filter((term) => term.length >= 2)
        .slice(0, 12);
}

function buildSearchSnippet(text: string, hitIndex: number, matchLength: number): string {
    const before = 120;
    const after = 220;
    const start = Math.max(0, hitIndex - before);
    const end = Math.min(text.length, hitIndex + Math.max(matchLength, 1) + after);
    const prefix = start > 0 ? "..." : "";
    const suffix = end < text.length ? "..." : "";
    return `${prefix}${text.slice(start, end)}${suffix}`;
}

function guessMimeType(filename: string, bytes: ArrayBuffer): string {
    return (
        guessMimeTypeFromExtension(filename) ||
        guessMimeTypeFromContents(bytes) ||
        "application/octet-stream"
    );
}

function bytesToUtf8(bytes: ArrayBuffer): string {
    return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
}

async function extractPdfText(bytes: ArrayBuffer): Promise<string> {
    const parsed = await pdfParse(Buffer.from(new Uint8Array(bytes)));
    return (parsed.text || "").trim();
}

function extractExcelText(bytes: ArrayBuffer): string {
    const workbook = XLSX.read(new Uint8Array(bytes), { type: "array" });
    const blocks: string[] = [];

    for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) {
            continue;
        }
        const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(
            sheet,
            {
                header: 1,
                blankrows: false,
                defval: "",
            },
        );

        blocks.push(`# Sheet: ${sheetName}`);
        for (const row of rows) {
            blocks.push(row.map((cell) => String(cell ?? "")).join(", "));
        }
    }

    return blocks.join("\n").trim();
}

async function extractImageText(
    ctx: UploadActionContext,
    storageId: Id<"_storage">,
    filename: string,
): Promise<string> {
    const apiKey = process.env.HUGGINGFACE_API_KEY;
    if (!apiKey) {
        return [
            `Image file uploaded: ${filename}`,
            "OCR was skipped because HUGGINGFACE_API_KEY is missing.",
        ].join(" ");
    }

    const fileBlob = await ctx.storage.get(storageId);
    if (!fileBlob) {
        return [
            `Image file uploaded: ${filename}`,
            "OCR failed because the image could not be loaded from storage.",
        ].join(" ");
    }

    try {
        const hf = new InferenceClient(apiKey);
        const ocrModel = process.env.HUGGINGFACE_IMAGE_OCR_MODEL ?? "microsoft/trocr-base-printed";
        const ocrResult = await hf.imageToText({
            model: ocrModel,
            data: await fileBlob.arrayBuffer(),
        });

        const text = Array.isArray(ocrResult)
            ? ocrResult
                  .map((entry) => (entry as { generated_text?: string }).generated_text ?? "")
                  .join("\n")
                  .trim()
            : (ocrResult as { generated_text?: string }).generated_text?.trim() ?? "";

        if (text) {
            return text;
        }
    } catch (_error) {
        // Keep upload flow stable if OCR provider is temporarily unavailable.
    }

    return [
        `Image file uploaded: ${filename}`,
        "OCR did not return readable text for this image.",
    ].join(" ");
}

function assertEmbeddingEnvConfigured() {
    const hasHuggingFaceKey = Boolean(process.env.HUGGINGFACE_API_KEY);

    if (!hasHuggingFaceKey) {
        throw new ConvexError(
            "Missing HUGGINGFACE_API_KEY in Convex environment. Set it in Convex Cloud env vars, then retry upload.",
        );
    }
}

async function extractTextContent(
    ctx: UploadActionContext,
    params: {
        storageId: Id<"_storage">;
        filename: string;
        bytes: ArrayBuffer;
        mimetype: string;
    },
): Promise<string> {
    const { storageId, bytes, mimetype } = params;

    if (mimetype === "application/pdf") {
        return extractPdfText(bytes);
    }

    if (
        mimetype === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        mimetype === "application/vnd.ms-excel"
    ) {
        return extractExcelText(bytes);
    }

    if (mimetype === "text/csv") {
        return bytesToUtf8(bytes);
    }

    if (mimetype === "text/plain" || mimetype === "text/markdown") {
        return bytesToUtf8(bytes);
    }

    if (mimetype === "text/html") {
        const html = bytesToUtf8(bytes);
        return html
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    if (mimetype.startsWith("image/")) {
        return extractImageText(ctx, storageId, params.filename);
    }

    throw new ConvexError(
        `Unsupported file type for extraction: ${mimetype}. Supported types: PDF, HTML, TXT/MD, CSV, XLS/XLSX, and images.`,
    );
}

export const searchFallbackInStoredFiles: any = internalAction({
    args: {
        organizationId: v.string(),
        query: v.string(),
        limit: v.optional(v.number()),
    },
    handler: async (
        ctx,
        args,
    ): Promise<{ contextText: string; matchedFile: string | null }> => {
        const query = args.query.trim();
        if (!query) {
            return { contextText: "", matchedFile: null };
        }

        const limit = Math.max(1, Math.min(args.limit ?? 10, MAX_STORAGE_FALLBACK_FILES));
        const files = (await ctx.runQuery((internal as any).private.files.listByOrganizationInternal, {
            organizationId: args.organizationId,
            limit,
        })) as Array<{
            _id: string;
            filename: string;
            mimetype: string;
            storageId: Id<"_storage">;
        }>;

        const normalizedQuery = query.toLowerCase();
        const terms = tokenizeSearchTerms(query);

        let bestMatch: null | { score: number; filename: string; snippet: string } = null;

        for (const file of files) {
            try {
                const blob = await ctx.storage.get(file.storageId);
                if (!blob) {
                    continue;
                }

                const bytes = await blob.arrayBuffer();
                const mimetype = file.mimetype || guessMimeType(file.filename, bytes);

                let extracted = "";
                try {
                    extracted = await extractTextContent(ctx, {
                        storageId: file.storageId,
                        filename: file.filename,
                        bytes,
                        mimetype,
                    });
                } catch {
                    if (mimetype.startsWith("text/") || mimetype === "application/json") {
                        extracted = bytesToUtf8(bytes);
                    } else {
                        continue;
                    }
                }

                const text = extracted.replace(/\s+/g, " ").trim();
                if (!text) {
                    continue;
                }

                const lower = text.toLowerCase();
                let score = 0;
                let hitIndex = lower.indexOf(normalizedQuery);

                if (hitIndex >= 0) {
                    score += 20;
                }

                for (const term of terms) {
                    const index = lower.indexOf(term);
                    if (index >= 0) {
                        score += 1;
                        if (hitIndex < 0) {
                            hitIndex = index;
                        }
                    }
                }

                if (score === 0 || hitIndex < 0) {
                    continue;
                }

                const snippet = buildSearchSnippet(text, hitIndex, normalizedQuery.length);
                if (!bestMatch || score > bestMatch.score) {
                    bestMatch = {
                        score,
                        filename: file.filename,
                        snippet,
                    };
                }
            } catch (error) {
                console.error("Storage fallback extraction failed", {
                    fileId: file._id,
                    filename: file.filename,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        }

        if (!bestMatch) {
            return { contextText: "", matchedFile: null };
        }

        return {
            contextText: [`Source: ${bestMatch.filename}`, bestMatch.snippet].join("\n"),
            matchedFile: bestMatch.filename,
        };
    },
});

export const addFile = action({
    args: {
        filename: v.string(),
        mimetype: v.string(),
        bytes: v.bytes(),
        category: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must be authenticated to upload knowledge files",
            });
        }

        const orgId = identity.orgId as string;
        if (!orgId) {
            throw new ConvexError({
                code: "UNAUTHORIZED",
                message: "User must belong to an organization to upload knowledge files",
            });
        }

        const billingAccess = await ctx.runQuery((internal as any).private.billingStore.getAccessByOrganizationId, {
            organizationId: orgId,
        });

        if (!billingAccess?.isPro) {
            throw new ConvexError({
                code: "PAYWALLED",
                message: "Knowledge base indexing is available on the Pro plan. Upgrade in Plans & Billing.",
            });
        }

        const { bytes, filename, category } = args;
        const mimetype = args.mimetype || guessMimeType(filename, bytes);
        assertEmbeddingEnvConfigured();

        const blob = new Blob([bytes], { type: mimetype });
        const storageId = await ctx.storage.store(blob);

        const text = await extractTextContent(ctx, {
            storageId,
            filename,
            bytes,
            mimetype,
        });

        const textForIndexing = text.trim()
            ? text
            : [
                  `Document uploaded: ${filename}`,
                  `MIME type: ${mimetype}`,
                  "No readable body text was extracted from this file.",
              ].join("\n");

        let ragEntry: { entryId: string; status: "pending" | "ready" | "replaced" };
        try {
            ragEntry = await rag.add(ctx, {
                namespace: orgId,
                key: `${filename}:${storageId}`,
                title: filename,
                text: textForIndexing,
                contentHash: await contentHashFromArrayBuffer(bytes),
                metadata: {
                    storageId,
                    filename,
                    mimetype,
                    category: category ?? "general",
                },
                onComplete: (internal as any).private.files.onKnowledgeFileIndexComplete,
            });
        } catch (error) {
            console.error("Failed to index uploaded knowledge file", {
                organizationId: orgId,
                filename,
                storageId,
                error: error instanceof Error ? error.message : String(error),
            });
            ragEntry = {
                entryId: `fallback:${storageId}`,
                status: "replaced",
            };
        }

        await ctx.runMutation(internal.private.files.insertKnowledgeFile, {
            organizationId: orgId,
            filename,
            mimetype,
            storageId,
            category,
            ragEntryId: ragEntry.entryId,
            ragStatus: ragEntry.status,
        });

        return {
            storageId,
            mimetype,
            ragEntryId: ragEntry.entryId,
            ragStatus: ragEntry.status,
        };
    },
});
