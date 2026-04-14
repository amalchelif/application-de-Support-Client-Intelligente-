import { NextResponse } from "next/server";
import { laytekProducts } from "@/lib/products";

function resolveWebhookUrl() {
  const explicit =
    process.env.LAYTEK_CATALOG_WEBHOOK_URL ||
    process.env.LAYTEK_SUPPORT_WEBHOOK_URL;
  if (explicit) return explicit;

  const convexCloudUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexCloudUrl) {
    return "";
  }

  return `${convexCloudUrl.replace(".cloud", ".site")}/webhooks/catalog`;
}

export async function POST() {
  const webhookUrl = resolveWebhookUrl();
  const publicKey =
    process.env.LAYTEK_CATALOG_WEBHOOK_PUBLIC_KEY ||
    process.env.LAYTEK_SUPPORT_WEBHOOK_PUBLIC_KEY;
  const secretKey =
    process.env.LAYTEK_CATALOG_WEBHOOK_SECRET_KEY ||
    process.env.LAYTEK_SUPPORT_WEBHOOK_SECRET_KEY;

  if (!webhookUrl || !publicKey || !secretKey) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Missing webhook configuration. Set LAYTEK_CATALOG_WEBHOOK_* or LAYTEK_SUPPORT_WEBHOOK_* values, and webhook URL or NEXT_PUBLIC_CONVEX_URL.",
      },
      { status: 400 },
    );
  }

  const payload = {
    source: "laytek-test-site",
    products: laytekProducts.map((item) => ({
      externalId: item.id,
      name: item.name,
      sku: item.id,
      stock: item.stock,
      price: item.price,
      currency: item.currency,
      status: item.stock > 0 ? "active" : "out_of_stock",
    })),
  };

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-widget-public-key": publicKey,
      "x-widget-secret-key": secretKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: await response.text(),
      },
      { status: response.status },
    );
  }

  const result = await response.json();
  return NextResponse.json({ ok: true, result });
}
