import Link from "next/link";

export function LaytekFooter() {
  return (
    <footer className="mt-10 border-t border-zinc-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-6 p-6 text-sm text-zinc-600 md:grid-cols-3 md:px-8">
        <div>
          <p className="text-lg font-bold text-zinc-900 [font-family:var(--font-heading)]">Laytek</p>
          <p className="mt-1">Smart electronics, pro gaming, home automation.</p>
        </div>
        <div>
          <p className="font-semibold text-zinc-900">Quick Links</p>
          <div className="mt-2 flex flex-col gap-1">
            <Link href="/products" className="hover:text-cyan-700">Products</Link>
            <Link href="/wishlist" className="hover:text-cyan-700">Wishlist</Link>
            <Link href="/cart" className="hover:text-cyan-700">Cart</Link>
          </div>
        </div>
        <div>
          <p className="font-semibold text-zinc-900">Support</p>
          <p className="mt-2">Need help? Use the floating Laytek Support widget on this site.</p>
        </div>
      </div>
    </footer>
  );
}
