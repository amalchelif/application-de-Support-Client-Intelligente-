"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";
import type { LaytekProduct } from "@/lib/products";

type SyncResult = {
  attempted: boolean;
  synced: boolean;
  statusCode?: number;
  reason?: string;
};

type ApiResponse = {
  ok: boolean;
  error?: string;
  products?: LaytekProduct[];
  product?: LaytekProduct;
  sync?: SyncResult;
};

type ProductForm = {
  name: string;
  category: LaytekProduct["category"];
  brand: string;
  stock: string;
  price: string;
  badge: string;
  features: string;
  image: string;
  shortDescription: string;
};

async function parseApiResponse(response: Response): Promise<ApiResponse> {
  const raw = await response.text();
  if (!raw.trim()) {
    return {
      ok: response.ok,
      error: response.ok ? undefined : `Empty server response (HTTP ${response.status}).`,
    };
  }

  try {
    return JSON.parse(raw) as ApiResponse;
  } catch {
    return {
      ok: false,
      error: `Invalid server response (HTTP ${response.status}).`,
    };
  }
}

const initialForm: ProductForm = {
  name: "",
  category: "Phones",
  brand: "",
  stock: "0",
  price: "0",
  badge: "",
  features: "",
  image: "",
  shortDescription: "",
};

function currencyTnd(amount: number) {
  return new Intl.NumberFormat("fr-TN", {
    style: "currency",
    currency: "TND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function LaytekAdminProductsPage() {
  const { userId, orgId } = useAuth();
  const [products, setProducts] = useState<LaytekProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(initialForm);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [stockDraft, setStockDraft] = useState<Record<string, string>>({});

  const totalInventory = useMemo(
    () => products.reduce((sum, item) => sum + item.stock, 0),
    [products],
  );

  const loadProducts = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/products", { cache: "no-store" });
      const payload = await parseApiResponse(response);

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Failed to load products.");
      }

      const nextProducts = payload.products ?? [];
      setProducts(nextProducts);
      setStockDraft(
        Object.fromEntries(nextProducts.map((item) => [item.id, String(item.stock)])),
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load products.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!userId || !orgId) {
      setIsLoading(false);
      return;
    }
    void loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, orgId]);

  const onAddProduct = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setSyncMessage(null);

    try {
      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          brand: form.brand,
          stock: Number(form.stock),
          price: Number(form.price),
          badge: form.badge,
          image: form.image,
          shortDescription: form.shortDescription,
          features: form.features
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        }),
      });

      const payload = await parseApiResponse(response);
      if (!response.ok || !payload.ok || !payload.product) {
        throw new Error(payload.error || "Failed to add product.");
      }

      setProducts((current) => [...current, payload.product!]);
      setStockDraft((current) => ({ ...current, [payload.product!.id]: String(payload.product!.stock) }));
      setForm(initialForm);

      if (payload.sync?.synced) {
        setSyncMessage("Product added and synced to support app webhook successfully.");
      } else {
        setSyncMessage(payload.sync?.reason || "Product added locally. Webhook sync not completed.");
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to add product.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const onUpdateStock = async (productId: string) => {
    setError(null);
    setSyncMessage(null);

    const nextStock = Number(stockDraft[productId] ?? "0");
    if (!Number.isFinite(nextStock) || nextStock < 0) {
      setError("Stock must be a non-negative number.");
      return;
    }

    try {
      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          id: productId,
          stock: nextStock,
        }),
      });

      const payload = await parseApiResponse(response);
      if (!response.ok || !payload.ok || !payload.product) {
        throw new Error(payload.error || "Failed to update stock.");
      }

      setProducts((current) =>
        current.map((item) => (item.id === payload.product!.id ? payload.product! : item)),
      );

      if (payload.sync?.synced) {
        setSyncMessage(`Stock updated for ${payload.product.name} and synced immediately.`);
      } else {
        setSyncMessage(payload.sync?.reason || "Stock updated locally. Webhook sync not completed.");
      }
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Failed to update stock.");
    }
  };

  if (!userId) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 p-4 md:p-8">
        <h1 className="text-2xl font-bold [font-family:var(--font-heading)]">Laytek Admin Products</h1>
        <p className="text-sm text-zinc-600">Please sign in first to manage organization catalog products.</p>
      </main>
    );
  }

  if (!orgId) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 p-4 md:p-8">
        <h1 className="text-2xl font-bold [font-family:var(--font-heading)]">Laytek Admin Products</h1>
        <p className="text-sm text-zinc-600">
          Select an active organization in Clerk before managing products.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-cyan-700">Admin</p>
        <h1 className="text-3xl font-bold [font-family:var(--font-heading)]">Organization Product Manager</h1>
        <p className="text-sm text-zinc-600">
          Add products or update stock for the active org. Every change can push immediately to your support app webhook.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
          <Badge variant="outline">Org: {orgId}</Badge>
          <Badge variant="outline">Products: {products.length}</Badge>
          <Badge variant="outline">Total units: {totalInventory}</Badge>
          <Link href="/products" className="font-medium text-cyan-700 underline">View storefront products</Link>
        </div>
      </header>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      ) : null}

      {syncMessage ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {syncMessage}
        </div>
      ) : null}

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Add Product</CardTitle>
            <CardDescription>Create a new product and sync it to support catalog webhook.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={onAddProduct}>
              <Input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Product name"
                required
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  className="border-input h-10 rounded-md border bg-transparent px-3 text-sm"
                  value={form.category}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      category: event.target.value as LaytekProduct["category"],
                    }))
                  }
                >
                  <option value="Phones">Phones</option>
                  <option value="Laptops">Laptops</option>
                  <option value="Gaming">Gaming</option>
                  <option value="Home">Home</option>
                </select>
                <Input
                  value={form.brand}
                  onChange={(event) => setForm((current) => ({ ...current, brand: event.target.value }))}
                  placeholder="Brand"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  type="number"
                  min="0"
                  value={form.stock}
                  onChange={(event) => setForm((current) => ({ ...current, stock: event.target.value }))}
                  placeholder="Stock"
                  required
                />
                <Input
                  type="number"
                  min="0"
                  value={form.price}
                  onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
                  placeholder="Price (TND)"
                  required
                />
              </div>

              <Input
                value={form.badge}
                onChange={(event) => setForm((current) => ({ ...current, badge: event.target.value }))}
                placeholder="Badge (optional)"
              />
              <Input
                value={form.image}
                onChange={(event) => setForm((current) => ({ ...current, image: event.target.value }))}
                placeholder="Image URL (optional)"
              />
              <Input
                value={form.shortDescription}
                onChange={(event) => setForm((current) => ({ ...current, shortDescription: event.target.value }))}
                placeholder="Short description (optional)"
              />
              <Input
                value={form.features}
                onChange={(event) => setForm((current) => ({ ...current, features: event.target.value }))}
                placeholder="Features, comma separated"
              />

              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Adding product..." : "Add Product + Sync"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Stock Update</CardTitle>
            <CardDescription>Update stock and push webhook instantly for each product.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? <p className="text-sm text-zinc-600">Loading products...</p> : null}
            {!isLoading && products.length === 0 ? (
              <p className="text-sm text-zinc-600">No products yet.</p>
            ) : null}

            {!isLoading
              ? products.map((item) => (
                  <div key={item.id} className="rounded-md border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-zinc-900">{item.name}</p>
                        <p className="text-xs text-zinc-600">
                          {item.id} | {item.category} | {currencyTnd(item.price)}
                        </p>
                      </div>
                      <Badge variant="outline">Current: {item.stock}</Badge>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Input
                        type="number"
                        min="0"
                        className="w-32"
                        value={stockDraft[item.id] ?? String(item.stock)}
                        onChange={(event) =>
                          setStockDraft((current) => ({
                            ...current,
                            [item.id]: event.target.value,
                          }))
                        }
                      />
                      <Button variant="outline" onClick={() => void onUpdateStock(item.id)}>
                        Update Stock + Sync
                      </Button>
                    </div>
                  </div>
                ))
              : null}
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
