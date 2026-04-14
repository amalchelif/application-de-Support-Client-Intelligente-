"use client"

import * as React from "react"
import {Provider} from "jotai";

import { ConvexProvider, ConvexReactClient } from "convex/react"

export function Providers({ children }: { children: React.ReactNode }) {
  const convexUrl = (process.env.NEXT_PUBLIC_CONVEX_URL || "").trim();

  if (!convexUrl) {
    return (
      <div className="flex h-dvh w-full items-center justify-center p-4 text-sm text-muted-foreground">
        Widget configuration error: missing NEXT_PUBLIC_CONVEX_URL.
      </div>
    );
  }

  let convex: ConvexReactClient;
  try {
    convex = new ConvexReactClient(convexUrl);
  } catch {
    return (
      <div className="flex h-dvh w-full items-center justify-center p-4 text-sm text-muted-foreground">
        Widget configuration error: invalid NEXT_PUBLIC_CONVEX_URL.
      </div>
    );
  }

  return (
   <ConvexProvider client={convex}>
      <Provider>
      {children}
      </Provider>
   </ConvexProvider>
  )
}
