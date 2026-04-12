import { internalMutation, internalQuery } from "../_generated/server";
import { v } from "convex/values";

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
}

function levenshteinDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));

  for (let i = 0; i < rows; i += 1) matrix[i]![0] = i;
  for (let j = 0; j < cols; j += 1) matrix[0]![j] = j;

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );

      // Damerau transposition support for adjacent swapped characters.
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        matrix[i]![j] = Math.min(matrix[i]![j]!, matrix[i - 2]![j - 2]! + 1);
      }
    }
  }

  return matrix[a.length]![b.length]!;
}

function tokenMatches(term: string, token: string): boolean {
  if (!term || !token) return false;
  if (token.includes(term) || term.includes(token)) return true;

  if (term.length < 4 || token.length < 4) {
    return false;
  }

  const distance = levenshteinDistance(term, token);
  const maxDistance = Math.max(term.length, token.length) >= 7 ? 2 : 1;
  return distance <= maxDistance;
}

function scoreProductMatch(queryTerms: string[], haystack: string): number {
  if (!queryTerms.length) return 0;
  const rawTokens = haystack.split(/\s+/).map((token) => normalizeToken(token)).filter(Boolean);
  const compactHay = normalizeToken(haystack);
  let score = 0;

  for (const term of queryTerms) {
    if (!term) continue;
    if (compactHay.includes(term)) {
      score += 2;
      continue;
    }

    const near = rawTokens.some((token) => tokenMatches(term, token));
    if (near) {
      score += 1;
    }
  }

  return score;
}

function detectCategoryFromTerms(terms: string[]): "phones" | "laptops" | "gaming" | "home" | null {
  const has = (value: string) => terms.some((term) => term === value || term === `${value}s`);

  if (has("phone") || has("mobile") || has("smartphone")) return "phones";
  if (has("laptop") || has("notebook")) return "laptops";
  if (has("gaming") || has("game")) return "gaming";
  if (has("home") || has("appliance")) return "home";

  return null;
}

function getSkuPrefixForCategory(category: "phones" | "laptops" | "gaming" | "home"): string {
  if (category === "phones") return "-PH-";
  if (category === "laptops") return "-LP-";
  if (category === "gaming") return "-GM-";
  return "-HM-";
}

export const upsertProduct = internalMutation({
  args: {
    organizationId: v.string(),
    externalId: v.string(),
    name: v.string(),
    sku: v.optional(v.string()),
    stock: v.number(),
    price: v.optional(v.number()),
    currency: v.optional(v.string()),
    status: v.optional(v.string()),
    source: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("catalogProducts")
      .withIndex("by_organizationId_and_externalId", (q) =>
        q.eq("organizationId", args.organizationId).eq("externalId", args.externalId),
      )
      .first();

    const payload = {
      organizationId: args.organizationId,
      externalId: args.externalId,
      name: args.name,
      sku: args.sku,
      stock: args.stock,
      price: args.price,
      currency: args.currency,
      status: args.status,
      source: args.source,
      updatedAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return existing._id;
    }

    return await ctx.db.insert("catalogProducts", payload);
  },
});

export const searchByQuery = internalQuery({
  args: {
    organizationId: v.string(),
    query: v.string(),
    limit: v.number(),
  },
  handler: async (ctx, args) => {
    const products = await ctx.db
      .query("catalogProducts")
      .withIndex("by_organizationId", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .take(200);

    const terms = args.query
      .toLowerCase()
      .split(/\s+/)
      .map((term) => normalizeToken(term))
      .filter(Boolean);

    const categoryIntent = detectCategoryFromTerms(terms);
    if (categoryIntent) {
      const prefix = getSkuPrefixForCategory(categoryIntent);
      const categoryMatches = products
        .filter((product) => {
          const sku = (product.sku ?? product.externalId ?? "").toUpperCase();
          return sku.includes(prefix);
        })
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, Math.max(1, args.limit));

      if (categoryMatches.length > 0) {
        return categoryMatches;
      }
    }

    const scored = products
      .map((product) => {
        const hay = `${product.name} ${product.sku ?? ""} ${product.externalId ?? ""} ${product.status ?? ""}`.toLowerCase();
        const score = scoreProductMatch(terms, hay);
        return { product, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || b.product.updatedAt - a.product.updatedAt)
      .slice(0, Math.max(1, args.limit));

    return scored.map((entry) => entry.product);
  },
});
