"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useParams } from "next/navigation";
import { ArrowLeftIcon, ShoppingCartIcon } from "lucide-react";
import { getLaytekProductById, laytekProducts } from "@/lib/products";
import { useLaytekStore } from "@/components/laytek-store-provider";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";

function currencyTnd(amount: number) {
  return new Intl.NumberFormat("fr-TN", {
    style: "currency",
    currency: "TND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function ProductDetailsPage() {
  const params = useParams<{ id: string }>();
  const product = getLaytekProductById(params.id);
  const { addToCart, toggleWishlist, isInWishlist } = useLaytekStore();

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return laytekProducts
      .filter((item) => item.category === product.category && item.id !== product.id)
      .slice(0, 3);
  }, [product]);

  if (!product) {
    return (
      <main className="mx-auto max-w-7xl space-y-4 p-4 md:p-8">
        <p className="text-sm text-zinc-600">Product not found.</p>
        <Button asChild variant="outline">
          <Link href="/products">Back to products</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <Button asChild variant="outline" className="gap-2">
        <Link href="/products">
          <ArrowLeftIcon className="size-4" />
          Back to products
        </Link>
      </Button>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden border-zinc-200 p-0">
          <img src={product.image} alt={product.name} className="h-full min-h-72 w-full object-cover" />
        </Card>

        <Card>
          <CardHeader className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge variant="outline">{product.category}</Badge>
              {product.badge ? <Badge>{product.badge}</Badge> : null}
            </div>
            <CardTitle className="text-3xl [font-family:var(--font-heading)]">{product.name}</CardTitle>
            <CardDescription>{product.shortDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-3xl font-black text-zinc-900">{currencyTnd(product.price)}</p>
            <p className="text-sm text-zinc-700">Available stock: <span className="font-semibold">{product.stock}</span></p>

            <div className="rounded-lg border bg-zinc-50 p-3">
              <p className="mb-2 text-sm font-semibold text-zinc-900">Technical Highlights</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700">
                {product.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button className="gap-2" onClick={() => addToCart(product.id)}>
                <ShoppingCartIcon className="size-4" />
                Add To Cart
              </Button>
              <Button variant="outline" onClick={() => toggleWishlist(product.id)}>
                {isInWishlist(product.id) ? "Remove from Wishlist" : "Add to Wishlist"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold [font-family:var(--font-heading)]">Related Products</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {relatedProducts.map((item) => (
            <Link key={item.id} href={`/products/${item.id}`} className="rounded-lg border border-zinc-200 bg-white p-3 hover:border-cyan-300">
              <p className="font-semibold text-zinc-900">{item.name}</p>
              <p className="mt-1 text-sm text-zinc-600">{currencyTnd(item.price)}</p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
