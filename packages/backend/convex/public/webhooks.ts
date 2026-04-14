import { httpAction } from "../_generated/server";
import { internal } from "../_generated/api";

const SIGNATURE_MAX_AGE_SECONDS = 5 * 60;

function normalizeSignatureHeader(signatureHeader: string | null): string | null {
  if (!signatureHeader) return null;
  const trimmed = signatureHeader.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("sha256=")) {
    return trimmed.slice("sha256=".length).toLowerCase();
  }
  return trimmed.toLowerCase();
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) {
    throw new Error("Invalid hex length");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBytes = hexToBytes(a);
  const bBytes = hexToBytes(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= aBytes[i]! ^ bBytes[i]!;
  }
  return diff === 0;
}

async function computeHmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signatureBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(signatureBuffer))
    .map((item) => item.toString(16).padStart(2, "0"))
    .join("");
}

export const catalog = httpAction(async (ctx, request) => {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const publicKey = request.headers.get("x-widget-public-key")?.trim();
  const legacySecretKey = request.headers.get("x-widget-secret-key")?.trim();
  const signatureHeader = normalizeSignatureHeader(request.headers.get("x-widget-signature"));
  const deliveryId = request.headers.get("x-widget-delivery-id")?.trim();
  const timestampHeader = request.headers.get("x-widget-timestamp")?.trim();
  const requireSignature = process.env.WEBHOOK_REQUIRE_SIGNATURE === "true";

  if (!publicKey) {
    return new Response("Missing public key", { status: 401 });
  }

  const credential = await ctx.runQuery((internal as any).private.webhooks.findCatalogCredentialByPublicKey, {
    publicKey,
  });

  if (!credential || !credential.enabled) {
    return new Response("Invalid API credentials", { status: 401 });
  }

  const rawBody = await request.text();

  const hasSignatureHeaders = Boolean(signatureHeader && deliveryId && timestampHeader);
  if (hasSignatureHeaders) {
    const timestampSeconds = Number(timestampHeader);
    if (!Number.isFinite(timestampSeconds)) {
      return new Response("Invalid timestamp", { status: 401 });
    }

    const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Math.floor(timestampSeconds));
    if (ageSeconds > SIGNATURE_MAX_AGE_SECONDS) {
      return new Response("Expired timestamp", { status: 401 });
    }

    const expectedSignature = await computeHmacSha256Hex(
      credential.secretKey,
      `${timestampHeader}.${rawBody}`,
    );

    if (!timingSafeEqualHex(expectedSignature, signatureHeader!)) {
      return new Response("Invalid signature", { status: 401 });
    }

    const replayCheck = await ctx.runMutation((internal as any).private.webhooks.recordCatalogDelivery, {
      organizationId: credential.organizationId,
      publicKey,
      deliveryId: deliveryId!,
      signature: signatureHeader!,
      timestamp: Math.floor(timestampSeconds * 1000),
    });

    if (replayCheck?.replay) {
      return new Response("Replay detected", { status: 409 });
    }
  } else {
    if (requireSignature) {
      return new Response("Missing required signature headers", { status: 401 });
    }

    if (!legacySecretKey || credential.secretKey !== legacySecretKey) {
      return new Response("Invalid API credentials", { status: 401 });
    }
  }

  let body: any;
  try {
    body = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const products = Array.isArray(body?.products) ? body.products : [body];
  let processed = 0;

  for (const item of products) {
    if (!item || !item.externalId || !item.name) {
      continue;
    }

    const stock = Number(item.stock ?? 0);
    const price = item.price === undefined || item.price === null ? undefined : Number(item.price);

    await ctx.runMutation((internal as any).private.catalogSync.upsertProduct, {
      organizationId: credential.organizationId,
      externalId: String(item.externalId),
      name: String(item.name),
      sku: item.sku ? String(item.sku) : undefined,
      stock: Number.isFinite(stock) ? stock : 0,
      price: price !== undefined && Number.isFinite(price) ? price : undefined,
      currency: item.currency ? String(item.currency) : undefined,
      status: item.status ? String(item.status) : undefined,
      source: body?.source ? String(body.source) : "webhook",
    });
    processed += 1;
  }

  return Response.json({ ok: true, processed });
});
