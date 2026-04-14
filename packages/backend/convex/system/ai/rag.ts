import type { EmbeddingModel } from "ai"; // el llm bech yekhou les informations eli fi les fichiers excel wala gyrou w bech yestamalhom mouch bech yjeweb men mokhou hedha yetsamma rag 

import { RAG } from "@convex-dev/rag";

import { components } from "../../_generated/api";

const modelId =
    process.env.HUGGINGFACE_EMBEDDING_MODEL ??
    "sentence-transformers/all-MiniLM-L6-v2";

const SUPPORTED_DIMENSIONS = new Set([128, 256, 512, 768, 1024, 1408, 1536, 2048, 3072, 4096]);

const embeddingDimension = Number.parseInt(
    process.env.HUGGINGFACE_EMBEDDING_DIMENSION ?? "768",
    10,
);

const targetDimension = SUPPORTED_DIMENSIONS.has(embeddingDimension)
    ? embeddingDimension
    : 768;

const huggingFaceApiKey = process.env.HUGGINGFACE_API_KEY;
if (!huggingFaceApiKey) {
    throw new Error(
        "HUGGINGFACE_API_KEY is required for RAG embeddings.",
    );
}

function meanPool(tokenEmbeddings: number[][]): number[] {
    if (!tokenEmbeddings.length) return [];
    const width = tokenEmbeddings[0]?.length ?? 0;
    const acc = new Array<number>(width).fill(0);
    for (const token of tokenEmbeddings) {
        for (let i = 0; i < width; i += 1) {
            acc[i] = (acc[i] ?? 0) + (token[i] ?? 0);
        }
    }
    return acc.map((value) => value / tokenEmbeddings.length);
}

function l2Normalize(vector: number[]): number[] {
    if (!vector.length) return vector;
    const sumSquares = vector.reduce((sum, value) => sum + value * value, 0);
    const norm = Math.sqrt(sumSquares);
    if (!Number.isFinite(norm) || norm === 0) return vector;
    return vector.map((value) => value / norm);
}

function resizeEmbedding(vector: number[], size: number): number[] {
    if (vector.length === size) return vector;
    if (vector.length > size) return vector.slice(0, size);
    return [...vector, ...new Array<number>(size - vector.length).fill(0)];
}

function normalizeEmbeddingShape(payload: unknown): number[] {
    if (!Array.isArray(payload) || payload.length === 0) {
        throw new Error("Hugging Face returned an empty embedding payload.");
    }

    const first = payload[0];
    if (typeof first === "number") {
        return payload as number[];
    }

    if (Array.isArray(first) && first.length > 0 && typeof first[0] === "number") {
        return meanPool(payload as number[][]);
    }

    if (
        Array.isArray(first) &&
        first.length > 0 &&
        Array.isArray(first[0]) &&
        first[0].length > 0 &&
        typeof first[0][0] === "number"
    ) {
        return meanPool(first as number[][]);
    }

    throw new Error("Unexpected Hugging Face embedding response shape.");
}

async function embedSingle(text: string, abortSignal?: AbortSignal): Promise<number[]> {
    const endpoint =
        process.env.HUGGINGFACE_EMBEDDING_URL ??
        `https://router.huggingface.co/hf-inference/models/${modelId}/pipeline/feature-extraction`;

    const response = await fetch(endpoint, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${huggingFaceApiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            inputs: [text],
            options: { wait_for_model: true, use_cache: true },
        }),
        signal: abortSignal,
    });

    if (!response.ok) {
        const details = await response.text();
        throw new Error(
            `Hugging Face embedding request failed (${response.status}) at ${endpoint}: ${details}`,
        );
    }

    const payload = (await response.json()) as unknown;
    return resizeEmbedding(l2Normalize(normalizeEmbeddingShape(payload)), targetDimension);
}

const embeddingModel: EmbeddingModel<string> = {
    specificationVersion: "v2",
    provider: "huggingface",
    modelId,
    maxEmbeddingsPerCall: 32,
    supportsParallelCalls: false,
    async doEmbed(options) {
        const embeddings: number[][] = [];
        for (const value of options.values) {
            embeddings.push(await embedSingle(value, options.abortSignal));
        }

        return {
            embeddings,
            usage: { tokens: 0 },
            warnings: [],
            response: undefined,
        };
    },
};

export const rag = new RAG(components.rag, {
    textEmbeddingModel: embeddingModel,
    embeddingDimension: targetDimension,
});