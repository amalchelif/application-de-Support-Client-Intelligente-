"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SignedIn, SignedOut, SignInButton, useUser } from "@clerk/nextjs";
import { useLaytekStore } from "@/components/laytek-store-provider";
import { laytekProducts } from "@/lib/products";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";

function currencyTnd(amount: number) {
  return new Intl.NumberFormat("fr-TN", {
    style: "currency",
    currency: "TND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function CheckoutPage() {
  const { user } = useUser();
  const { cartItems, createCodOrder } = useLaytekStore();

  const cartProducts = useMemo(
    () =>
      Object.entries(cartItems)
        .map(([id, qty]) => {
          const product = laytekProducts.find((item) => item.id === id);
          if (!product) return null;
          return { product, qty };
        })
        .filter((item): item is { product: (typeof laytekProducts)[number]; qty: number } => Boolean(item)),
    [cartItems],
  );

  const subtotal = cartProducts.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  const shipping = cartProducts.length > 0 ? 15 : 0;
  const total = subtotal + shipping;

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Tunis");
  const [address, setAddress] = useState("");
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);

  const placeCashOnDeliveryOrder = () => {
    if (!fullName.trim() || !phone.trim() || !address.trim() || cartProducts.length === 0) {
      return;
    }
    const created = createCodOrder({
      fullName: fullName.trim(),
      phone: phone.trim(),
      city: city.trim(),
      address: address.trim(),
    });
    if (created) {
      setPlacedOrderId(created.id);
    }
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-emerald-700">Laytek Checkout</p>
        <h1 className="text-3xl font-bold [font-family:var(--font-heading)]">Cash On Delivery</h1>
        <p className="text-sm text-zinc-600">Complete your order with simple delivery payment.</p>
      </header>

      <SignedOut>
        <Card>
          <CardHeader>
            <CardTitle>Login Required</CardTitle>
            <CardDescription>Please login before placing a cash-on-delivery order.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <SignInButton mode="modal">
              <Button>Login to Continue</Button>
            </SignInButton>
            <Button asChild variant="outline">
              <Link href="/cart">Back to cart</Link>
            </Button>
          </CardContent>
        </Card>
      </SignedOut>

      <SignedIn>
        {placedOrderId ? (
          <Card className="border-emerald-300 bg-emerald-50">
            <CardHeader>
              <CardTitle>Order Confirmed</CardTitle>
              <CardDescription>
                Your cash-on-delivery order has been placed. Laytek team will contact you shortly.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-zinc-700">Order reference: <span className="font-semibold">{placedOrderId}</span></p>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="/orders">View My Orders</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/products">Continue Shopping</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <section className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Delivery Information</CardTitle>
                <CardDescription>Fill delivery details for COD order confirmation.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-sm font-medium">Full name</label>
                  <Input value={fullName} onChange={(event) => setFullName(event.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">Phone number</label>
                  <Input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+216 ..." />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">City</label>
                  <Input value={city} onChange={(event) => setCity(event.target.value)} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-sm font-medium">Full address</label>
                  <Input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Street, building, floor" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600">Items</span>
                  <span>{cartProducts.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600">Subtotal</span>
                  <span>{currencyTnd(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600">Shipping</span>
                  <span>{currencyTnd(shipping)}</span>
                </div>
                <div className="border-t pt-2">
                  <div className="flex items-center justify-between font-semibold">
                    <span>Total</span>
                    <span>{currencyTnd(total)}</span>
                  </div>
                </div>
                <p className="rounded-md border border-zinc-200 bg-zinc-50 p-2 text-xs text-zinc-600">
                  Payment method: Cash on Delivery only.
                </p>
                <Button
                  className="w-full"
                  onClick={placeCashOnDeliveryOrder}
                  disabled={!fullName.trim() || !phone.trim() || !address.trim() || cartProducts.length === 0}
                >
                  Place COD Order
                </Button>
              </CardContent>
            </Card>
          </section>
        )}
      </SignedIn>
    </main>
  );
}
