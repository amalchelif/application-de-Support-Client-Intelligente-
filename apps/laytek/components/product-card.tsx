"use client";

import Link from "next/link";
import { HeartIcon, ShoppingCartIcon } from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { cn } from "@workspace/ui/lib/utils";
import { useLaytekStore } from "@/components/laytek-store-provider";
import type { LaytekProduct } from "@/lib/products";

function currencyTnd(amount: number) {
  return new Intl.NumberFormat("fr-TN", {
    style: "currency",
    currency: "TND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ProductCard({ product }: { product: LaytekProduct }) {
  const { addToCart, isInWishlist, toggleWishlist } = useLaytekStore();
  const liked = isInWishlist(product.id);

  return (
    <Card className="overflow-hidden border-zinc-200">
      <div className="relative">
        <Link href={`/products/${product.id}`}>
          <img src={product.image} alt={product.name} className="h-44 w-full object-cover" />
        </Link>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className={cn("absolute top-2 right-2 bg-white/90", liked && "text-pink-600")}
          onClick={(event) => {
            event.preventDefault();
            toggleWishlist(product.id);
          }}
          aria-label="Toggle wishlist"
        >
          <HeartIcon className={cn("size-4", liked && "fill-pink-600")} />
        </Button>
      </div>
      <CardHeader className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="outline">{product.category}</Badge>
          {product.badge ? <Badge>{product.badge}</Badge> : null}
        </div>
        <CardTitle className="line-clamp-2 text-lg">
          <Link href={`/products/${product.id}`} className="hover:text-cyan-700">
            {product.name}
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm text-zinc-600">
        <p>
          Brand: <span className="font-medium text-zinc-900">{product.brand}</span>
        </p>
        <p>
          Stock: <span className="font-medium text-zinc-900">{product.stock}</span>
        </p>
        <p className="text-base font-bold text-zinc-900">{currencyTnd(product.price)}</p>
        <Button className="mt-2 w-full gap-2" variant="secondary" onClick={() => addToCart(product.id)}>
          <ShoppingCartIcon className="size-4" />
          Add To Cart
        </Button>
      </CardContent>
    </Card>
  );
}
