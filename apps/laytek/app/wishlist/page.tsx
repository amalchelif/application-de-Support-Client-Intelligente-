"use client";

import Link from "next/link";
import { HeartIcon } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { useLaytekStore } from "@/components/laytek-store-provider";
import { laytekProducts } from "@/lib/products";
import { Button } from "@workspace/ui/components/button";

export default function WishlistPage() {
  const { wishlistIds } = useLaytekStore();

  const products = laytekProducts.filter((item) => wishlistIds.includes(item.id));

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-pink-700">Laytek Wishlist</p>
        <h1 className="text-3xl font-bold [font-family:var(--font-heading)]">Your Favorites</h1>
      </header>

      {products.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center">
          <HeartIcon className="mx-auto size-8 text-pink-600" />
          <p className="mt-3 text-zinc-700">No favorite items yet.</p>
          <Button asChild className="mt-4">
            <Link href="/products">Browse Products</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}
