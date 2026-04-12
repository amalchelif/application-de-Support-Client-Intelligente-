"use client";

import Link from "next/link";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { laytekProducts } from "@/lib/products";
import { Badge } from "@workspace/ui/components/badge";
import { ProductCard } from "@/components/product-card";

function ProductsContent() {
  const searchParams = useSearchParams();
  const categoryFilter = searchParams.get("category");

  const filteredProducts = useMemo(() => {
    if (!categoryFilter) return laytekProducts;
    return laytekProducts.filter((item) => item.category === categoryFilter);
  }, [categoryFilter]);

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-cyan-700">Laytek Catalog</p>
        <h1 className="text-3xl font-bold [font-family:var(--font-heading)]">All Products</h1>
        <p className="text-sm text-zinc-600">A complete electric and smart tech catalog for testing support scenarios.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Badge variant={categoryFilter ? "outline" : "default"}>All</Badge>
          <Badge variant={categoryFilter === "Phones" ? "default" : "outline"}>Phones</Badge>
          <Badge variant={categoryFilter === "Laptops" ? "default" : "outline"}>Laptops</Badge>
          <Badge variant={categoryFilter === "Gaming" ? "default" : "outline"}>Gaming</Badge>
          <Badge variant={categoryFilter === "Home" ? "default" : "outline"}>Home</Badge>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredProducts.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>

      <p className="text-sm text-zinc-600">
        Back to <Link href="/" className="font-semibold text-cyan-700 underline">Laytek home</Link>
      </p>
    </main>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-7xl p-4 md:p-8">Loading products...</main>}>
      <ProductsContent />
    </Suspense>
  );
}
