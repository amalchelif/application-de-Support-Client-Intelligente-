import { createHmac, randomUUID } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  addOrgProduct,
  getOrgProducts,
  updateOrgProduct,
} from "@/lib/product-db";
import type { LaytekProduct } from "@/lib/products";

type SyncResult = {
  attempted: boolean;
  synced: boolean;
  statusCode?: number;
  reason?: string;
};

const VALID_CATEGORIES = ["Phones", "Laptops", "Gaming", "Home"] as const;

function ensureOrgAccess(userId: string | null | undefined, orgId: string | null | undefined) {
  if (!userId) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  if (!orgId) {
    return NextResponse.json(
      { ok: false, error: "Active organization is required. Please select an organization first." },
      { status: 403 },
    );
  }

  return null;
}

function generateProductId(category: LaytekProduct["category"], existingIds: Set<string>) {
  const prefixMap: Record<LaytekProduct["category"], string> = {
    Phones: "LT-PH",
    Laptops: "LT-LP",
    Gaming: "LT-GM",
    Home: "LT-HM",
  };

  const prefix = prefixMap[category];
  let sequence = existingIds.size + 1;
  while (sequence < 10000) {
    const candidate = `${prefix}-${String(sequence).padStart(3, "0")}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
    sequence += 1;
  }

  return `${prefix}-${Date.now()}`;
}

function parseCategory(value: unknown): LaytekProduct["category"] | null {
  if (typeof value !== "string") return null;
  if (value === "Phones" || value === "Laptops" || value === "Gaming" || value === "Home") {
    return value;
  }
  return null;
}

function toWebhookProduct(product: LaytekProduct) {
  return {
    externalId: product.id,
    name: product.name,
    sku: product.id,
    stock: product.stock,
    price: product.price,
    currency: product.currency,
    status: product.stock > 0 ? "active" : "out_of_stock",
  };
}

async function pushCatalogWebhook(orgId: string, products: LaytekProduct[]): Promise<SyncResult> {
  const webhookUrl = process.env.LAYTEK_SUPPORT_WEBHOOK_URL?.trim();
  const publicKey = process.env.LAYTEK_SUPPORT_WEBHOOK_PUBLIC_KEY?.trim();
  const secretKey = process.env.LAYTEK_SUPPORT_WEBHOOK_SECRET_KEY?.trim();

  if (!webhookUrl || !publicKey || !secretKey) {
    return {
      attempted: false,
      synced: false,
      reason: "Missing webhook env vars in Laytek (.env).",
    };
  }

  const payload = {
    source: `laytek-admin:${orgId}`,
    products: products.map((item) => toWebhookProduct(item)),
  };

  const rawBody = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const deliveryId = `laytek-${randomUUID()}`;
  const signature = createHmac("sha256", secretKey)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-widget-public-key": publicKey,
      "x-widget-secret-key": secretKey,
      "x-widget-delivery-id": deliveryId,
      "x-widget-timestamp": timestamp,
      "x-widget-signature": `sha256=${signature}`,
    },
    body: rawBody,
  });

  if (!response.ok) {
    const responseText = await response.text();
    return {
      attempted: true,
      synced: false,
      statusCode: response.status,
      reason: responseText || "Webhook request failed.",
    };
  }

  return {
    attempted: true,
    synced: true,
    statusCode: response.status,
  };
}

export async function GET() {
  try {
    const { userId, orgId } = await auth();
    const blocked = ensureOrgAccess(userId, orgId);
    if (blocked) return blocked;

    const products = await getOrgProducts(orgId!);
    return NextResponse.json({ ok: true, products });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to load organization products.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const { userId, orgId } = await auth();
    const blocked = ensureOrgAccess(userId, orgId);
    if (blocked) return blocked;

    const body = (await request.json()) as Partial<LaytekProduct>;
    const category = parseCategory(body.category);

    if (!body.name?.trim() || !category || !body.brand?.trim()) {
      return NextResponse.json(
        { ok: false, error: "name, category, and brand are required." },
        { status: 400 },
      );
    }

    const stock = Number(body.stock ?? 0);
    const price = Number(body.price ?? 0);
    if (!Number.isFinite(stock) || stock < 0 || !Number.isFinite(price) || price < 0) {
      return NextResponse.json(
        { ok: false, error: "stock and price must be non-negative numbers." },
        { status: 400 },
      );
    }

    const currentProducts = await getOrgProducts(orgId!);
    const existingIds = new Set(currentProducts.map((item) => item.id));
    const nextId = body.id?.trim() || generateProductId(category, existingIds);

    if (existingIds.has(nextId)) {
      return NextResponse.json(
        { ok: false, error: `Product id ${nextId} already exists.` },
        { status: 409 },
      );
    }

    const product: LaytekProduct = {
      id: nextId,
      name: body.name.trim(),
      category,
      brand: body.brand.trim(),
      stock: Math.floor(stock),
      price: Math.floor(price),
      currency: "TND",
      image: body.image?.trim() || "https://images.unsplash.com/photo-1517336714739-489689fd1ca8?auto=format&fit=crop&w=900&q=80",
      shortDescription: body.shortDescription?.trim() || "New product added from Laytek admin panel.",
      features: Array.isArray(body.features)
        ? body.features.map((item) => String(item).trim()).filter(Boolean)
        : ["New catalog item"],
      badge: body.badge?.trim() || undefined,
    };

    await addOrgProduct(orgId!, product);
    const fullCatalog = await getOrgProducts(orgId!);
    const sync = await pushCatalogWebhook(orgId!, fullCatalog);

    return NextResponse.json({
      ok: true,
      product,
      sync,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to create product.",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { userId, orgId } = await auth();
    const blocked = ensureOrgAccess(userId, orgId);
    if (blocked) return blocked;

    const body = (await request.json()) as {
      id?: string;
      stock?: number;
      price?: number;
      name?: string;
      badge?: string;
    };

    if (!body.id?.trim()) {
      return NextResponse.json({ ok: false, error: "id is required." }, { status: 400 });
    }

    const updates: Partial<LaytekProduct> = {};
    if (body.stock !== undefined) {
      const stock = Number(body.stock);
      if (!Number.isFinite(stock) || stock < 0) {
        return NextResponse.json({ ok: false, error: "stock must be a non-negative number." }, { status: 400 });
      }
      updates.stock = Math.floor(stock);
    }

    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json({ ok: false, error: "price must be a non-negative number." }, { status: 400 });
      }
      updates.price = Math.floor(price);
    }

    if (body.name?.trim()) {
      updates.name = body.name.trim();
    }

    if (body.badge !== undefined) {
      updates.badge = body.badge.trim() || undefined;
    }

    const product = await updateOrgProduct(orgId!, body.id.trim(), updates);
    if (!product) {
      return NextResponse.json({ ok: false, error: "Product not found." }, { status: 404 });
    }

    const fullCatalog = await getOrgProducts(orgId!);
    const sync = await pushCatalogWebhook(orgId!, fullCatalog);

    return NextResponse.json({
      ok: true,
      product,
      sync,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to update product.",
      },
      { status: 500 },
    );
  }
}
