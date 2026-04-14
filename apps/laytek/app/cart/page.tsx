"use client";

import Link from "next/link";
import { MinusIcon, PlusIcon, ShoppingCartIcon, Trash2Icon } from "lucide-react";
import { useLaytekStore } from "@/components/laytek-store-provider";
import { laytekProducts } from "@/lib/products";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";

function currencyTnd(amount: number) {
  return new Intl.NumberFormat("fr-TN", {
    style: "currency",
    currency: "TND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function CartPage() {
  const { cartItems, addToCart, decreaseFromCart, removeFromCart, clearCart } = useLaytekStore();

  const cartProducts = Object.entries(cartItems)
    .map(([id, qty]) => {
      const product = laytekProducts.find((item) => item.id === id);
      if (!product) return null;
      return { product, qty };
    })
    .filter((item): item is { product: (typeof laytekProducts)[number]; qty: number } => Boolean(item));

  const subtotal = cartProducts.reduce((sum, item) => sum + item.product.price * item.qty, 0);

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-emerald-700">Laytek Cart</p>
        <h1 className="text-3xl font-bold [font-family:var(--font-heading)]">Your Cart</h1>
      </header>

      {cartProducts.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center">
          <ShoppingCartIcon className="mx-auto size-8 text-emerald-600" />
          <p className="mt-3 text-zinc-700">Your cart is empty.</p>
          <Button asChild className="mt-4">
            <Link href="/products">Start Shopping</Link>
          </Button>
        </div>
      ) : (
        <section className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {cartProducts.map((item) => (
              <Card key={item.product.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.product.name}</p>
                    <p className="text-sm text-zinc-600">{currencyTnd(item.product.price)} each</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="icon" variant="outline" onClick={() => decreaseFromCart(item.product.id)}>
                      <MinusIcon className="size-4" />
                    </Button>
                    <span className="w-8 text-center text-sm font-semibold">{item.qty}</span>
                    <Button size="icon" variant="outline" onClick={() => addToCart(item.product.id)}>
                      <PlusIcon className="size-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => removeFromCart(item.product.id)}>
                      <Trash2Icon className="size-4 text-red-600" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-zinc-600">Subtotal</span>
                <span className="font-semibold">{currencyTnd(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-zinc-600">Shipping</span>
                <span className="font-semibold">{currencyTnd(15)}</span>
              </div>
              <div className="border-t pt-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Total</span>
                  <span className="text-lg font-black">{currencyTnd(subtotal + 15)}</span>
                </div>
              </div>
              <Button asChild className="w-full">
                <Link href="/checkout">Checkout (Cash On Delivery)</Link>
              </Button>
              <Button className="w-full" variant="outline" onClick={clearCart}>
                Clear Cart
              </Button>
            </CardContent>
          </Card>
        </section>
      )}
    </main>
  );
}
