"use client";

import Link from "next/link";
import {
  Bot,
  Code2,
  DatabaseZap,
  Globe,
  Leaf,
  MessageSquare,
  Server,
  Sparkles,
  Webhook,
} from "lucide-react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";

const embedSnippet = `<script
  src="https://YOUR-WEB-APP/api/widget/embed"
  data-organization-id="org_123"
  data-widget-url="https://YOUR-WIDGET-APP"
></script>`;

const webhookHeaders = `content-type: application/json
x-widget-public-key: <public-key>
x-widget-secret-key: <secret-key>`;

const payloadExample = `{
  "source": "shopify",
  "products": [
    {
      "externalId": "sku-1",
      "name": "Sneaker A",
      "sku": "SN-A",
      "stock": 12,
      "price": 89,
      "currency": "USD",
      "status": "active"
    }
  ]
}`;

const nextFrontend = `// app/layout.tsx
import Script from "next/script";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          src="https://YOUR-WEB-APP/api/widget/embed"
          data-organization-id="org_123"
          data-widget-url="https://YOUR-WIDGET-APP"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}`;

const nextBackend = `// app/api/catalog-sync/route.ts
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const body = await req.json();

  const res = await fetch("https://YOUR-CONVEX-SITE/webhooks/catalog", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-widget-public-key": process.env.WIDGET_PUBLIC_KEY!,
      "x-widget-secret-key": process.env.WIDGET_SECRET_KEY!,
    },
    body: JSON.stringify({
      source: "nextjs-backend",
      products: body.products,
    }),
  });

  if (!res.ok) {
    return NextResponse.json({ ok: false, error: await res.text() }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}`;

const expressBackend = `// src/routes/catalogSync.ts
import express from "express";

const router = express.Router();

router.post("/catalog-sync", async (req, res) => {
  const response = await fetch("https://YOUR-CONVEX-SITE/webhooks/catalog", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-widget-public-key": process.env.WIDGET_PUBLIC_KEY || "",
      "x-widget-secret-key": process.env.WIDGET_SECRET_KEY || "",
    },
    body: JSON.stringify({
      source: "express-backend",
      products: req.body.products,
    }),
  });

  if (!response.ok) {
    return res.status(500).json({ ok: false, error: await response.text() });
  }

  res.json({ ok: true });
});

export default router;`;

const expressWire = `// src/server.ts
import catalogSyncRouter from "./routes/catalogSync";
app.use("/api", catalogSyncRouter);`;

const springController = `// src/main/java/com/example/integration/CatalogSyncController.java
@RestController
@RequestMapping("/api")
public class CatalogSyncController {
  @Value("\${widget.public.key}")
  private String publicKey;

  @Value("\${widget.secret.key}")
  private String secretKey;

  private final RestTemplate restTemplate = new RestTemplate();

  @PostMapping("/catalog-sync")
  public ResponseEntity<String> sync(@RequestBody Map<String, Object> payload) {
    HttpHeaders headers = new HttpHeaders();
    headers.setContentType(MediaType.APPLICATION_JSON);
    headers.set("x-widget-public-key", publicKey);
    headers.set("x-widget-secret-key", secretKey);

    Map<String, Object> body = Map.of(
      "source", "springboot-backend",
      "products", payload.get("products")
    );

    HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers);
    return restTemplate.exchange(
      "https://YOUR-CONVEX-SITE/webhooks/catalog",
      HttpMethod.POST,
      entity,
      String.class
    );
  }
}`;

const springProps = `# src/main/resources/application.properties
widget.public.key=pub_xxxxx
widget.secret.key=sec_xxxxx`;

const curlExample = `curl -X POST "https://YOUR-CONVEX-SITE/webhooks/catalog" \\
  -H "content-type: application/json" \\
  -H "x-widget-public-key: YOUR_PUBLIC_KEY" \\
  -H "x-widget-secret-key: YOUR_SECRET_KEY" \\
  -d '{"source":"manual","products":[{"externalId":"sku-1","name":"Sneaker A","stock":12}]}'`;

type FrameworkKey = "nextjs" | "express" | "spring";

const frameworkDetails: Record<
  FrameworkKey,
  {
    label: string;
    subtitle: string;
    frontendTitle?: string;
    frontendCode?: string;
    backendTitle: string;
    backendCode: string;
    extraTitle?: string;
    extraCode?: string;
  }
> = {
  nextjs: {
    label: "Next.js",
    subtitle: "App Router website + API route",
    frontendTitle: "Add widget script in app/layout.tsx",
    frontendCode: nextFrontend,
    backendTitle: "Send catalog sync in app/api/catalog-sync/route.ts",
    backendCode: nextBackend,
  },
  express: {
    label: "Express.js",
    subtitle: "Node backend with webhook forwarding",
    backendTitle: "Create src/routes/catalogSync.ts",
    backendCode: expressBackend,
    extraTitle: "Wire router in src/server.ts",
    extraCode: expressWire,
  },
  spring: {
    label: "Spring Boot",
    subtitle: "Java backend + application properties",
    backendTitle: "Create CatalogSyncController.java",
    backendCode: springController,
    extraTitle: "Set keys in application.properties",
    extraCode: springProps,
  },
};

function CodeBlock({ title, code }: { title?: string; code: string }) {
  return (
    <div className="space-y-2">
      {title ? <p className="text-sm font-semibold text-foreground">{title}</p> : null}
      <pre className="overflow-x-auto rounded-xl border bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-100 shadow-inner">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

export default function Page() {
  const guideSteps = [
    "Generate catalog webhook keys from Integrations.",
    "Embed the widget script in your website.",
    "Use your framework backend route to POST product updates.",
    "Test with cURL and verify AI answers use live stock data.",
  ];

  return (
    <div className="relative overflow-hidden p-4 md:p-6">
      <div className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 left-0 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative space-y-6">
        <Card className="border-2 border-cyan-500/20 bg-linear-to-br from-cyan-500/10 via-background to-emerald-500/10">
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-cyan-500 text-white hover:bg-cyan-600">Customer Onboarding</Badge>
              <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                Integration Toolkit
              </Badge>
            </div>
            <CardTitle className="font-serif text-3xl leading-tight md:text-4xl">
              <span className="font-black italic text-cyan-700 dark:text-cyan-300">Integration Guide</span>
              <span className="font-medium text-foreground"> for Real Projects</span>
            </CardTitle>
            <CardDescription className="max-w-3xl text-base">
              Pick your stack and copy only what you need. This guide is designed to be fast,
              <span className="font-bold text-foreground"> clear</span>, and
              <span className="italic text-foreground"> production-ready</span>.
            </CardDescription>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="default" className="bg-cyan-600 text-white hover:bg-cyan-700">
                <Link href="/integrations">Back to Integrations</Link>
              </Button>
            </div>
          </CardHeader>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Sparkles className="size-5 text-cyan-600" />
                Quick Setup Plan
              </CardTitle>
              <CardDescription>Follow these four steps in order.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {guideSteps.map((step, index) => (
                <div key={step} className="flex items-start gap-3 rounded-md border p-3">
                  <span className="mt-0.5 inline-flex size-6 items-center justify-center rounded-full bg-cyan-600 text-xs font-bold text-white">
                    {index + 1}
                  </span>
                  <p className="text-muted-foreground">
                    <span className="font-semibold text-foreground">Step {index + 1}:</span> {step}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MessageSquare className="size-5 text-emerald-600" />
                Social Channel Mode
              </CardTitle>
              <CardDescription>Set how Facebook and Instagram should reply.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>
                <span className="font-semibold text-foreground">comments</span> for public replies only.
              </p>
              <p>
                <span className="font-semibold text-foreground">messages</span> for private DM handling.
              </p>
              <p>
                <span className="font-semibold text-foreground">both</span> to support all user paths.
              </p>
              <p className="rounded-md bg-emerald-500/10 p-3 text-foreground/90">
                Escalated and resolved statuses still apply, so your human-handoff process stays consistent.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Globe className="size-5 text-cyan-600" />
              Step 1: Embed The Widget
            </CardTitle>
            <CardDescription>Paste this in your root layout or main HTML template.</CardDescription>
          </CardHeader>
          <CardContent>
            <CodeBlock code={embedSnippet} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Webhook className="size-5 text-cyan-600" />
              Step 2: Webhook Headers + Payload
            </CardTitle>
            <CardDescription>
              Use API keys from Integrations in every catalog sync request.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <CodeBlock title="Required headers" code={webhookHeaders} />
            <CodeBlock title="Payload example" code={payloadExample} />
          </CardContent>
        </Card>

        <Card className="border-cyan-500/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Code2 className="size-5 text-cyan-600" />
              Step 3: Choose Your Framework
            </CardTitle>
            <CardDescription>
              Click an icon and we show the exact guide for that framework.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="nextjs" className="w-full">
              <TabsList className="grid h-auto w-full grid-cols-1 gap-2 bg-transparent p-0 sm:grid-cols-3">
                <TabsTrigger
                  value="nextjs"
                  className="h-auto rounded-lg border border-cyan-500/20 px-3 py-3 data-[state=active]:border-cyan-500/60 data-[state=active]:bg-cyan-500/10"
                >
                  <Bot className="size-4" />
                  Next.js
                </TabsTrigger>
                <TabsTrigger
                  value="express"
                  className="h-auto rounded-lg border border-cyan-500/20 px-3 py-3 data-[state=active]:border-cyan-500/60 data-[state=active]:bg-cyan-500/10"
                >
                  <Server className="size-4" />
                  Express.js
                </TabsTrigger>
                <TabsTrigger
                  value="spring"
                  className="h-auto rounded-lg border border-cyan-500/20 px-3 py-3 data-[state=active]:border-cyan-500/60 data-[state=active]:bg-cyan-500/10"
                >
                  <Leaf className="size-4" />
                  Spring Boot
                </TabsTrigger>
              </TabsList>

              {(Object.keys(frameworkDetails) as FrameworkKey[]).map((key) => {
                const item = frameworkDetails[key];
                return (
                  <TabsContent key={key} value={key} className="mt-4 space-y-4">
                    <div className="rounded-lg border bg-muted/30 p-4">
                      <p className="font-serif text-lg font-bold text-foreground">{item.label}</p>
                      <p className="text-sm italic text-muted-foreground">{item.subtitle}</p>
                    </div>

                    {item.frontendCode ? (
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-base">{item.frontendTitle}</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <CodeBlock code={item.frontendCode} />
                        </CardContent>
                      </Card>
                    ) : null}

                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">{item.backendTitle}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <CodeBlock code={item.backendCode} />
                      </CardContent>
                    </Card>

                    {item.extraCode ? (
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-base">{item.extraTitle}</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <CodeBlock code={item.extraCode} />
                        </CardContent>
                      </Card>
                    ) : null}
                  </TabsContent>
                );
              })}
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <DatabaseZap className="size-5 text-cyan-600" />
              Step 4: Test In One Command
            </CardTitle>
            <CardDescription>Run this and confirm your sync endpoint is accepted.</CardDescription>
          </CardHeader>
          <CardContent>
            <CodeBlock code={curlExample} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
