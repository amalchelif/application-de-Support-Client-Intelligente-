import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";

const PROVIDERS = ["stripe", "livekit", "zendesk", "slack", "facebook", "instagram", "catalog"] as const;
type Provider = (typeof PROVIDERS)[number];

function normalizeProvider(provider: string): Provider {
  if (
    provider === "stripe" ||
    provider === "livekit" ||
    provider === "zendesk" ||
    provider === "slack" ||
    provider === "facebook" ||
    provider === "instagram" ||
    provider === "catalog"
  ) {
    return provider;
  }
  throw new ConvexError({
    code: "BAD_REQUEST",
    message: "Unsupported integration provider.",
  });
}

function maskSecret(secretToken: string | undefined): { hasSecret: boolean; secretSuffix?: string } {
  if (!secretToken || !secretToken.trim()) {
    return { hasSecret: false };
  }
  const cleaned = secretToken.trim();
  return {
    hasSecret: true,
    secretSuffix: cleaned.slice(-4),
  };
}

function normalizeResponseMode(
  responseMode: string | undefined,
): "comments" | "messages" | "both" | undefined {
  if (!responseMode) return undefined;
  if (responseMode === "comments" || responseMode === "messages" || responseMode === "both") {
    return responseMode;
  }
  throw new ConvexError({
    code: "BAD_REQUEST",
    message: "Invalid response mode.",
  });
}

function generateKey(prefix: string): string {
  const part = () => Math.random().toString(36).slice(2, 10);
  return `${prefix}_${part()}${part()}`;
}

async function getAuthOrg(ctx: { auth: { getUserIdentity: () => Promise<any> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must be authenticated to access integrations.",
    });
  }

  const organizationId = identity.orgId as string | undefined;
  if (!organizationId) {
    throw new ConvexError({
      code: "UNAUTHORIZED",
      message: "User must belong to an organization to access integrations.",
    });
  }

  return { organizationId };
}

export const getCatalog = query({
  args: {},
  handler: async () => {
    return PROVIDERS;
  },
});

export const getMany = query({
  args: {},
  handler: async (ctx) => {
    const { organizationId } = await getAuthOrg(ctx);
    const existing = await ctx.db
      .query("integrationConnections")
      .withIndex("by_organizationId", (q) => q.eq("organizationId", organizationId))
      .collect();

    const map = new Map(existing.map((item) => [item.provider, item]));
    return PROVIDERS.map((provider) => {
      const record = map.get(provider);
      return {
        provider,
        status: record?.status ?? "disconnected",
        enabled: record?.enabled ?? false,
        displayName: record?.displayName ?? "",
        accountId: record?.accountId ?? "",
        apiBaseUrl: record?.apiBaseUrl ?? "",
        notes: record?.notes ?? "",
        responseMode: record?.responseMode ?? null,
        hasSecret: record?.hasSecret ?? false,
        secretSuffix: record?.secretSuffix ?? null,
        lastError: record?.lastError ?? null,
        updatedAt: record?.updatedAt ?? null,
      };
    });
  },
});

export const upsert = mutation({
  args: {
    provider: v.string(),
    enabled: v.boolean(),
    displayName: v.optional(v.string()),
    accountId: v.optional(v.string()),
    apiBaseUrl: v.optional(v.string()),
    notes: v.optional(v.string()),
    responseMode: v.optional(v.string()),
    secretToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { organizationId } = await getAuthOrg(ctx);
    const provider = normalizeProvider(args.provider);

    const existing = await ctx.db
      .query("integrationConnections")
      .withIndex("by_organizationId_and_provider", (q) =>
        q.eq("organizationId", organizationId).eq("provider", provider),
      )
      .first();

    const responseMode = normalizeResponseMode(args.responseMode);
    const secretState = maskSecret(args.secretToken);
    const hasSecret = args.secretToken === undefined
      ? (existing?.hasSecret ?? false)
      : secretState.hasSecret;
    const secretSuffix = args.secretToken === undefined
      ? (existing?.secretSuffix ?? undefined)
      : secretState.secretSuffix;
    const hasConnectionDetails = Boolean(
      args.accountId?.trim() || existing?.accountId?.trim() || args.apiBaseUrl?.trim() || existing?.apiBaseUrl?.trim() || hasSecret,
    );

    const status = args.enabled && hasConnectionDetails ? "connected" : "error";
    const lastError = args.enabled && !hasConnectionDetails
      ? "Provide account ID, API URL, or secret to enable this integration."
      : undefined;

    const payload = {
      organizationId,
      provider,
      status,
      enabled: args.enabled,
      displayName: args.displayName?.trim() || undefined,
      accountId: args.accountId?.trim() || undefined,
      apiBaseUrl: args.apiBaseUrl?.trim() || undefined,
      notes: args.notes?.trim() || undefined,
      responseMode,
      hasSecret,
      secretSuffix,
      lastError,
      updatedAt: Date.now(),
    } as const;

    if (existing) {
      await ctx.db.patch(existing._id, payload);
      if ((provider === "facebook" || provider === "instagram") && args.secretToken?.trim()) {
        const credential = await ctx.db
          .query("integrationApiCredentials")
          .withIndex("by_organizationId_and_provider", (q) =>
            q.eq("organizationId", organizationId).eq("provider", provider),
          )
          .first();

        const credentialPayload = {
          organizationId,
          provider,
          publicKey: args.accountId?.trim() || existing.accountId || provider,
          secretKey: args.secretToken.trim(),
          enabled: args.enabled,
          updatedAt: Date.now(),
        } as const;

        if (credential) {
          await ctx.db.patch(credential._id, credentialPayload);
        } else {
          await ctx.db.insert("integrationApiCredentials", credentialPayload);
        }
      }
      return existing._id;
    }

    const createdId = await ctx.db.insert("integrationConnections", payload);

    if ((provider === "facebook" || provider === "instagram") && args.secretToken?.trim()) {
      await ctx.db.insert("integrationApiCredentials", {
        organizationId,
        provider,
        publicKey: args.accountId?.trim() || provider,
        secretKey: args.secretToken.trim(),
        enabled: args.enabled,
        updatedAt: Date.now(),
      });
    }

    return createdId;
  },
});

export const disconnect = mutation({
  args: {
    provider: v.string(),
  },
  handler: async (ctx, args) => {
    const { organizationId } = await getAuthOrg(ctx);
    const provider = normalizeProvider(args.provider);

    const existing = await ctx.db
      .query("integrationConnections")
      .withIndex("by_organizationId_and_provider", (q) =>
        q.eq("organizationId", organizationId).eq("provider", provider),
      )
      .first();

    if (!existing) {
      return { ok: true };
    }

    await ctx.db.patch(existing._id, {
      status: "disconnected",
      enabled: false,
      hasSecret: false,
      secretSuffix: undefined,
      lastError: undefined,
      updatedAt: Date.now(),
    });

    if (provider === "facebook" || provider === "instagram") {
      const credential = await ctx.db
        .query("integrationApiCredentials")
        .withIndex("by_organizationId_and_provider", (q) =>
          q.eq("organizationId", organizationId).eq("provider", provider),
        )
        .first();

      if (credential) {
        await ctx.db.patch(credential._id, {
          enabled: false,
          updatedAt: Date.now(),
        });
      }
    }

    return { ok: true };
  },
});

export const syncSocialCredentials = mutation({
  args: {
    provider: v.union(v.literal("facebook"), v.literal("instagram")),
    enabled: v.boolean(),
    credentials: v.array(
      v.object({
        publicKey: v.string(),
        secretKey: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const { organizationId } = await getAuthOrg(ctx);

    const incoming = args.credentials
      .map((item) => ({
        publicKey: item.publicKey.trim(),
        secretKey: item.secretKey.trim(),
      }))
      .filter((item) => item.publicKey.length > 0 && item.secretKey.length > 0);

    const existing = await ctx.db
      .query("integrationApiCredentials")
      .withIndex("by_organizationId_and_provider", (q) =>
        q.eq("organizationId", organizationId).eq("provider", args.provider),
      )
      .collect();

    const existingByPublicKey = new Map(existing.map((item) => [item.publicKey, item]));
    const incomingKeys = new Set(incoming.map((item) => item.publicKey));

    for (const item of incoming) {
      const existingCredential = existingByPublicKey.get(item.publicKey);
      const payload = {
        organizationId,
        provider: args.provider,
        publicKey: item.publicKey,
        secretKey: item.secretKey,
        enabled: args.enabled,
        updatedAt: Date.now(),
      } as const;

      if (existingCredential) {
        await ctx.db.patch(existingCredential._id, payload);
      } else {
        await ctx.db.insert("integrationApiCredentials", payload);
      }
    }

    for (const item of existing) {
      if (incomingKeys.has(item.publicKey)) continue;
      await ctx.db.patch(item._id, {
        enabled: false,
        updatedAt: Date.now(),
      });
    }

    return {
      synced: incoming.length,
    };
  },
});

export const getCatalogWebhookKeys = query({
  args: {},
  handler: async (ctx) => {
    const { organizationId } = await getAuthOrg(ctx);
    const existing = await ctx.db
      .query("integrationApiCredentials")
      .withIndex("by_organizationId_and_provider", (q) =>
        q.eq("organizationId", organizationId).eq("provider", "catalog"),
      )
      .first();

    if (!existing) {
      return {
        publicKey: null,
        hasSecret: false,
        secretSuffix: null,
        enabled: false,
      };
    }

    return {
      publicKey: existing.publicKey,
      hasSecret: true,
      secretSuffix: existing.secretKey.slice(-4),
      enabled: existing.enabled,
    };
  },
});

export const rotateCatalogWebhookKeys = mutation({
  args: {
    enabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { organizationId } = await getAuthOrg(ctx);

    const publicKey = generateKey("pub");
    const secretKey = generateKey("sec");

    const existing = await ctx.db
      .query("integrationApiCredentials")
      .withIndex("by_organizationId_and_provider", (q) =>
        q.eq("organizationId", organizationId).eq("provider", "catalog"),
      )
      .first();

    const payload = {
      organizationId,
      provider: "catalog" as const,
      publicKey,
      secretKey,
      enabled: args.enabled ?? true,
      updatedAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, payload);
    } else {
      await ctx.db.insert("integrationApiCredentials", payload);
    }

    return {
      publicKey,
      secretKey,
      enabled: payload.enabled,
    };
  },
});
