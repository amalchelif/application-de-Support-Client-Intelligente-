"use client";

import Link from "next/link";
import { BoxIcon } from "lucide-react";
import { useLaytekStore } from "@/components/laytek-store-provider";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";

function currencyTnd(amount: number) {
  return new Intl.NumberFormat("fr-TN", {
    style: "currency",
    currency: "TND",
    maximumFractionDigits: 0,
  }).format(amount);
}

const statusLabel: Record<string, string> = {
  placed: "Placed",
  processing: "Processing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
};

export default function OrdersPage() {
  const { orders } = useLaytekStore();

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-indigo-700">Laytek Orders</p>
        <h1 className="text-3xl font-bold [font-family:var(--font-heading)]">My Orders</h1>
        <p className="text-sm text-zinc-600">Track your cash-on-delivery requests and delivery estimate.</p>
      </header>

      {orders.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No Orders Yet</CardTitle>
            <CardDescription>Once you place an order, it will show up here.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/products">Start Shopping</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <section className="space-y-3">
          {orders.map((order) => (
            <Card key={order.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-xl">Order {order.id}</CardTitle>
                  <span className="rounded-full bg-indigo-100 px-2 py-1 text-xs font-semibold text-indigo-700">
                    {statusLabel[order.status] ?? order.status}
                  </span>
                </div>
                <CardDescription>
                  Placed on {new Date(order.createdAt).toLocaleString()} • ETA: {order.estimatedDelivery}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-2 text-sm text-zinc-700 sm:grid-cols-2">
                  <p><span className="font-semibold">Name:</span> {order.fullName}</p>
                  <p><span className="font-semibold">Phone:</span> {order.phone}</p>
                  <p><span className="font-semibold">City:</span> {order.city}</p>
                  <p><span className="font-semibold">Payment:</span> Cash on Delivery</p>
                </div>
                <p className="text-sm text-zinc-700"><span className="font-semibold">Address:</span> {order.address}</p>

                <div className="space-y-2 rounded-md border bg-zinc-50 p-3">
                  {order.items.map((item) => (
                    <div key={`${order.id}-${item.productId}`} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2 text-zinc-700">
                        <BoxIcon className="size-4" />
                        <span>{item.name} x{item.quantity}</span>
                      </div>
                      <span className="font-semibold">{currencyTnd(item.price * item.quantity)}</span>
                    </div>
                  ))}
                  <div className="border-t pt-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span>Subtotal</span>
                      <span>{currencyTnd(order.subtotal)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Shipping</span>
                      <span>{currencyTnd(order.shipping)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-bold">
                      <span>Total</span>
                      <span>{currencyTnd(order.total)}</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}
    </main>
  );
}
