"use client";

import Link from "next/link";
import { SignedIn, SignedOut, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { HeartIcon, MenuIcon, SearchIcon, ShoppingCartIcon } from "lucide-react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { useLaytekStore } from "@/components/laytek-store-provider";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "Products", href: "/products" },
  { label: "Admin", href: "/admin/products" },
  { label: "Orders", href: "/orders" },
  { label: "Wishlist", href: "/wishlist" },
  { label: "Cart", href: "/cart" },
  { label: "Deals", href: "/products?category=Gaming" },
];

export function LaytekNavbar() {
  const { cartCount, wishlistCount } = useLaytekStore();

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 p-3 md:px-8">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
            <MenuIcon className="size-5" />
          </Button>
          <Link href="/" className="text-xl font-black tracking-tight text-zinc-900 [font-family:var(--font-heading)]">
            Laytek
          </Link>
          <Badge className="hidden bg-cyan-600 text-white md:inline-flex">Electro Store</Badge>
        </div>

        <nav className="hidden items-center gap-5 px-4 md:flex">
          {navLinks.map((item) => (
            <Link key={item.label} href={item.href} className="text-sm font-medium text-zinc-700 hover:text-cyan-700">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <div className="hidden w-64 items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2 md:flex">
            <SearchIcon className="size-4 text-zinc-500" />
            <Input
              placeholder="Search products"
              className="border-none bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>

          <Button asChild variant="ghost" className="relative" size="icon">
            <Link href="/wishlist" aria-label="Wishlist">
              <HeartIcon className="size-5" />
              {wishlistCount > 0 ? (
                <span className="absolute -top-1 -right-1 inline-flex size-5 items-center justify-center rounded-full bg-cyan-600 text-xs font-bold text-white">
                  {wishlistCount}
                </span>
              ) : null}
            </Link>
          </Button>

          <Button asChild variant="ghost" className="relative" size="icon">
            <Link href="/cart" aria-label="Cart">
              <ShoppingCartIcon className="size-5" />
              {cartCount > 0 ? (
                <span className="absolute -top-1 -right-1 inline-flex size-5 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  {cartCount}
                </span>
              ) : null}
            </Link>
          </Button>

          <SignedOut>
            <SignInButton mode="modal">
              <Button variant="outline" size="sm">Login</Button>
            </SignInButton>
            <SignUpButton mode="modal">
              <Button size="sm">Register</Button>
            </SignUpButton>
          </SignedOut>

          <SignedIn>
            <UserButton afterSignOutUrl="/" />
          </SignedIn>
        </div>
      </div>
    </header>
  );
}
