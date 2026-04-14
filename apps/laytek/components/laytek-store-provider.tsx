"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { laytekProducts } from "@/lib/products";

type CartItems = Record<string, number>;

export type LaytekOrder = {
  id: string;
  createdAt: number;
  status: "placed" | "processing" | "out_for_delivery" | "delivered";
  fullName: string;
  phone: string;
  city: string;
  address: string;
  items: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  subtotal: number;
  shipping: number;
  total: number;
  paymentMethod: "cash_on_delivery";
  estimatedDelivery: string;
};

type CreateOrderPayload = {
  fullName: string;
  phone: string;
  city: string;
  address: string;
};

type LaytekStoreContextValue = {
  cartItems: CartItems;
  wishlistIds: string[];
  orders: LaytekOrder[];
  cartCount: number;
  wishlistCount: number;
  latestOrder: LaytekOrder | null;
  isInWishlist: (id: string) => boolean;
  getCartQuantity: (id: string) => number;
  addToCart: (id: string) => void;
  decreaseFromCart: (id: string) => void;
  removeFromCart: (id: string) => void;
  toggleWishlist: (id: string) => void;
  createCodOrder: (payload: CreateOrderPayload) => LaytekOrder | null;
  clearCart: () => void;
};

const LaytekStoreContext = createContext<LaytekStoreContextValue | null>(null);

export function LaytekStoreProvider({ children }: { children: React.ReactNode }) {
  const [cartItems, setCartItems] = useState<CartItems>({});
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [orders, setOrders] = useState<LaytekOrder[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("laytek-store-state");
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        cartItems?: CartItems;
        wishlistIds?: string[];
        orders?: LaytekOrder[];
      };
      setCartItems(parsed.cartItems ?? {});
      setWishlistIds(parsed.wishlistIds ?? []);
      setOrders(parsed.orders ?? []);
    } catch {
      // Ignore corrupted local storage and start fresh.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "laytek-store-state",
        JSON.stringify({
          cartItems,
          wishlistIds,
          orders,
        }),
      );
    } catch {
      // Ignore storage write failures (private mode or full quota).
    }
  }, [cartItems, wishlistIds, orders]);

  const cartCount = useMemo(
    () => Object.values(cartItems).reduce((sum, qty) => sum + qty, 0),
    [cartItems],
  );

  const addToCart = (id: string) => {
    setCartItems((prev) => ({
      ...prev,
      [id]: (prev[id] ?? 0) + 1,
    }));
  };

  const decreaseFromCart = (id: string) => {
    setCartItems((prev) => {
      const current = prev[id] ?? 0;
      if (current <= 1) {
        const { [id]: _removed, ...rest } = prev;
        return rest;
      }
      return {
        ...prev,
        [id]: current - 1,
      };
    });
  };

  const removeFromCart = (id: string) => {
    setCartItems((prev) => {
      const { [id]: _removed, ...rest } = prev;
      return rest;
    });
  };

  const toggleWishlist = (id: string) => {
    setWishlistIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const clearCart = () => setCartItems({});

  const createCodOrder = (payload: CreateOrderPayload) => {
    const cartLines = Object.entries(cartItems)
      .map(([id, quantity]) => {
        const product = laytekProducts.find((item) => item.id === id);
        if (!product) return null;
        return {
          productId: product.id,
          name: product.name,
          price: product.price,
          quantity,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (cartLines.length === 0) {
      return null;
    }

    const subtotal = cartLines.reduce((sum, line) => sum + line.price * line.quantity, 0);
    const shipping = 15;
    const total = subtotal + shipping;

    const estimatedDate = new Date();
    estimatedDate.setDate(estimatedDate.getDate() + 2);

    const newOrder: LaytekOrder = {
      id: `LTK-${Date.now().toString().slice(-8)}`,
      createdAt: Date.now(),
      status: "placed",
      fullName: payload.fullName,
      phone: payload.phone,
      city: payload.city,
      address: payload.address,
      items: cartLines,
      subtotal,
      shipping,
      total,
      paymentMethod: "cash_on_delivery",
      estimatedDelivery: estimatedDate.toLocaleDateString("en-GB"),
    };

    setOrders((prev) => [newOrder, ...prev]);
    setCartItems({});

    return newOrder;
  };

  const value: LaytekStoreContextValue = {
    cartItems,
    wishlistIds,
    orders,
    cartCount,
    wishlistCount: wishlistIds.length,
    latestOrder: orders[0] ?? null,
    isInWishlist: (id: string) => wishlistIds.includes(id),
    getCartQuantity: (id: string) => cartItems[id] ?? 0,
    addToCart,
    decreaseFromCart,
    removeFromCart,
    toggleWishlist,
    createCodOrder,
    clearCart,
  };

  return <LaytekStoreContext.Provider value={value}>{children}</LaytekStoreContext.Provider>;
}

export function useLaytekStore() {
  const context = useContext(LaytekStoreContext);
  if (!context) {
    throw new Error("useLaytekStore must be used inside LaytekStoreProvider");
  }
  return context;
}
