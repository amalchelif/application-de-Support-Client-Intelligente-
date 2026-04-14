"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, RefreshCwIcon, ShieldCheckIcon, TruckIcon, ZapIcon } from "lucide-react";
import { laytekProducts } from "@/lib/products";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { ProductCard } from "@/components/product-card";

function currencyTnd(amount: number) {
  return new Intl.NumberFormat("fr-TN", { style: "currency", currency: "TND", maximumFractionDigits: 0 }).format(amount);
}

export default function Page() {
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const catalogSummary = useMemo(() => {
    const totalStock = laytekProducts.reduce((sum, item) => sum + item.stock, 0);
    const lowStock = laytekProducts.filter((item) => item.stock <= 10).length;
    const topPrice = Math.max(...laytekProducts.map((item) => item.price));

    return {
      totalProducts: laytekProducts.length,
      totalStock,
      lowStock,
      topPrice,
    };
  }, []);

  const syncCatalogToBackend = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const response = await fetch("/api/catalog-sync", { method: "POST" });
      const data = await response.json();
      if (!response.ok || !data?.ok) {
        setSyncMessage(`Sync failed: ${data?.error ?? "Unknown error"}`);
      } else {
        setSyncMessage(`Catalog synced successfully. Processed: ${data?.result?.processed ?? laytekProducts.length}`);
      }
    } catch (error) {
      setSyncMessage(error instanceof Error ? `Sync failed: ${error.message}` : "Sync failed: unknown error");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_20%_10%,rgba(14,165,233,0.20),transparent_35%),radial-gradient(circle_at_90%_20%,rgba(16,185,129,0.14),transparent_30%),linear-gradient(180deg,#fafafa,#f4f8fb)]">
      <div className="mx-auto max-w-7xl space-y-8 p-4 pb-12 md:p-8">
        <header className="rounded-2xl border border-cyan-200/70 bg-white/80 p-6 shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-cyan-600 text-white hover:bg-cyan-700">Laytek Test Store</Badge>
            <Badge variant="outline">Electronics & Smart Home</Badge>
          </div>
          <h1 className="mt-4 text-4xl font-black leading-tight text-zinc-900 [font-family:var(--font-heading)] md:text-5xl">
            Laytek
            <span className="ml-2 italic text-cyan-700">Ecommerce Lab</span>
          </h1>
          <p className="mt-3 max-w-3xl text-zinc-600">
            A full-featured test storefront to validate widget embed and catalog API sync with your support platform.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild className="gap-2">
              <Link href="/products">
                Browse Products
                <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
            <Button type="button" variant="outline" onClick={() => void syncCatalogToBackend()} disabled={syncing} className="gap-2">
              {syncing ? <RefreshCwIcon className="size-4 animate-spin" /> : <ZapIcon className="size-4" />}
              {syncing ? "Syncing Catalog..." : "Sync Catalog To Backend"}
            </Button>
          </div>
          {syncMessage ? (
            <p className="mt-3 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700">{syncMessage}</p>
          ) : null}
        </header>

        <section className="grid gap-4 md:grid-cols-3">
          <Card className="border-cyan-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <TruckIcon className="size-5 text-cyan-700" />
                Express Delivery
              </CardTitle>
              <CardDescription>Fast shipping all over Tunisia in 24 to 48h.</CardDescription>
            </CardHeader>
          </Card>
          <Card className="border-emerald-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShieldCheckIcon className="size-5 text-emerald-700" />
                Official Warranty
              </CardTitle>
              <CardDescription>Authentic products with official local warranty.</CardDescription>
            </CardHeader>
          </Card>
          <Card className="border-amber-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ZapIcon className="size-5 text-amber-700" />
                Hot Deals Daily
              </CardTitle>
              <CardDescription>Promotions on gaming, phones, laptops, and accessories.</CardDescription>
            </CardHeader>
          </Card>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Products</CardDescription>
              <CardTitle className="text-3xl">{catalogSummary.totalProducts}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Stock Units</CardDescription>
              <CardTitle className="text-3xl">{catalogSummary.totalStock}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Low Stock Items</CardDescription>
              <CardTitle className="text-3xl">{catalogSummary.lowStock}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Highest Price</CardDescription>
              <CardTitle className="text-2xl">{currencyTnd(catalogSummary.topPrice)}</CardTitle>
            </CardHeader>
          </Card>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-bold [font-family:var(--font-heading)]">Featured Products</h2>
            <Button asChild variant="outline" className="gap-2">
              <Link href="/products">
                View all
                <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {laytekProducts.slice(0, 3).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-2xl [font-family:var(--font-heading)]">Shop by Category</CardTitle>
              <CardDescription>Popular Laytek categories for realistic ecommerce navigation testing.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {[
                { label: "Smartphones", href: "/products?category=Phones", accent: "bg-cyan-100 text-cyan-800" },
                { label: "Laptops", href: "/products?category=Laptops", accent: "bg-violet-100 text-violet-800" },
                { label: "Gaming", href: "/products?category=Gaming", accent: "bg-amber-100 text-amber-800" },
                { label: "Home Tech", href: "/products?category=Home", accent: "bg-emerald-100 text-emerald-800" },
              ].map((category) => (
                <Link key={category.label} href={category.href} className="rounded-xl border border-zinc-200 p-4 hover:border-cyan-300 hover:bg-cyan-50/40">
                  <p className="font-semibold text-zinc-900">{category.label}</p>
                  <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${category.accent}`}>
                    Explore
                  </span>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Need Help Fast?</CardTitle>
              <CardDescription>Test support widget integration directly on Laytek storefront.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-zinc-700">
              <p>Use the floating Laytek Support button for customer assistance.</p>
              <p>Ask about stock, pricing, and delivery policies.</p>
              <p>Validate if catalog sync updates AI responses.</p>
            </CardContent>
          </Card>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-zinc-700">
          <p className="font-semibold text-zinc-900">Testing checklist</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Set NEXT_PUBLIC_LAYTEK_WIDGET_ORG_ID in laytek env and reload this site.</li>
            <li>Confirm floating support button appears on Laytek.</li>
            <li>Click Sync Catalog To Backend and verify successful processed count.</li>
            <li>Ask widget about a product stock/price to confirm backend catalog grounding.</li>
          </ol>
        </section>
      </div>
    </main>
  );
}
