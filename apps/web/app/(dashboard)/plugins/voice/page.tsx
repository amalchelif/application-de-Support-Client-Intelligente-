"use client";

import { Button } from "@workspace/ui/components/button";
import Link from "next/link";

const Page = () => {
  return (
    <div className="space-y-6 p-4 md:p-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Voice Assistant</h1>
        <p className="text-sm text-muted-foreground">
          LiveKit is now the active voice transport. Configure voice behavior from Widget Customization and backend env vars.
        </p>
      </section>

      <section className="space-y-4 rounded-lg border bg-background p-4">
        <div className="space-y-3 text-sm text-muted-foreground">
          <p>
            Organization-level voice options are now managed in Widget Customization (voice greeting, voice enabled toggle).
          </p>
          <p>Required backend env vars:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>LIVEKIT_URL</li>
            <li>LIVEKIT_API_KEY</li>
            <li>LIVEKIT_API_SECRET</li>
          </ul>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild type="button">
            <Link href="/customization">Open Widget Customization</Link>
          </Button>
          <Button asChild type="button" variant="outline">
            <Link href="/integrations">Open Integrations</Link>
          </Button>
        </div>
      </section>
    </div>
  );
};

export default Page;
