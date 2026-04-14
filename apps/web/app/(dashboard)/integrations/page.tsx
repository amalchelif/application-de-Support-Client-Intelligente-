"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { CameraIcon, CheckCircle2Icon, Globe2Icon, UnplugIcon } from "lucide-react";
import { api } from "@workspace/backend/_generated/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";

type IntegrationProvider = "facebook" | "instagram";

type IntegrationRecord = {
  provider: IntegrationProvider;
  status: "connected" | "disconnected" | "error";
  enabled: boolean;
  displayName: string;
  accountId: string;
  apiBaseUrl: string;
  notes: string;
  responseMode: "comments" | "messages" | "both" | null;
  hasSecret: boolean;
  secretSuffix: string | null;
  lastError: string | null;
  updatedAt: number | null;
};

const providerMeta: Record<IntegrationProvider, { title: string; description: string }> = {
  facebook: {
    title: "Facebook",
    description: "Connect your Facebook page to automate comment and message responses.",
  },
  instagram: {
    title: "Instagram",
    description: "Connect your Instagram business account to automate support interactions.",
  },
};

const providerDefaults: Record<IntegrationProvider, { apiBaseUrl: string; accountId: string }> = {
  facebook: {
    apiBaseUrl: "https://graph.facebook.com",
    accountId: "facebook-page",
  },
  instagram: {
    apiBaseUrl: "https://graph.instagram.com",
    accountId: "instagram-business",
  },
};

const statusClass: Record<
  IntegrationRecord["status"],
  "default" | "secondary" | "destructive" | "outline" | "ghost" | "link"
> = {
  connected: "default",
  disconnected: "outline",
  error: "destructive",
};

const Page = () => {
  const { orgId } = useAuth();
  const searchParams = useSearchParams();
  const allIntegrations =
    (useQuery((api as any).private.integrations.getMany, {}) ?? []) as IntegrationRecord[];
  const catalogWebhookKeys = useQuery((api as any).private.integrations.getCatalogWebhookKeys, {}) as
    | {
        publicKey: string | null;
        hasSecret: boolean;
        secretSuffix: string | null;
        enabled: boolean;
      }
    | undefined;
  const upsertIntegration = useMutation((api as any).private.integrations.upsert);
  const disconnectIntegration = useMutation((api as any).private.integrations.disconnect);
  const rotateCatalogWebhookKeys = useMutation((api as any).private.integrations.rotateCatalogWebhookKeys);

  const [pendingProvider, setPendingProvider] = useState<IntegrationProvider | null>(null);
  const [disconnectingProvider, setDisconnectingProvider] = useState<IntegrationProvider | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [newCatalogSecret, setNewCatalogSecret] = useState<string | null>(null);
  const [isRotatingKeys, setIsRotatingKeys] = useState(false);
  const oauthStatus = searchParams.get("oauth");
  const oauthProvider = searchParams.get("provider");
  const oauthReason = searchParams.get("reason");
  const oauthMock = searchParams.get("mock") === "1";
  const integrations = useMemo(
    () => allIntegrations.filter((item) => item.provider === "facebook" || item.provider === "instagram"),
    [allIntegrations],
  );

  const sortedIntegrations = useMemo(
    () =>
      integrations.slice().sort((a, b) => {
        if (a.status === b.status) return a.provider.localeCompare(b.provider);
        if (a.status === "connected") return -1;
        if (b.status === "connected") return 1;
        if (a.status === "error") return -1;
        if (b.status === "error") return 1;
        return a.provider.localeCompare(b.provider);
      }),
    [integrations],
  );

  const embedScriptUrl = typeof window === "undefined"
    ? "https://<your-web-domain>/api/widget/embed"
    : `${window.location.origin}/api/widget/embed`;
  const widgetAppUrl = process.env.NEXT_PUBLIC_WIDGET_APP_URL ?? "http://localhost:3001";
  const embedSnippet = `<script\n  src="${embedScriptUrl}"\n  data-organization-id="${orgId ?? "org_xxxxx"}"\n  data-widget-url="${widgetAppUrl}"\n  data-title="Support"\n></script>`;

  const webhookEndpoint = typeof window === "undefined"
    ? "https://<your-convex-site>/webhooks/catalog"
    : `${process.env.NEXT_PUBLIC_CONVEX_URL?.replace(".cloud", ".site") ?? "https://<your-convex-site>"}/webhooks/catalog`;
  const webhookCurl = `curl -X POST "${webhookEndpoint}" \\\n+  -H "content-type: application/json" \\\n+  -H "x-widget-public-key: ${catalogWebhookKeys?.publicKey ?? "<public-key>"}" \\\n+  -H "x-widget-delivery-id: delivery_123" \\\n+  -H "x-widget-timestamp: 1712345678" \\\n+  -H "x-widget-signature: sha256=<hmac_of_timestamp_dot_raw_body>" \\\n+  -H "x-widget-secret-key: ${newCatalogSecret ?? "<secret-key>"}" \\\n+  -d '{"source":"shopify","products":[{"externalId":"sku-1","name":"Sneaker A","sku":"SN-A","stock":12,"price":89,"currency":"USD","status":"active"}]}'`;

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setGlobalError("Clipboard copy failed. Please copy manually.");
    }
  };

  const onRotateCatalogKeys = async () => {
    setGlobalError(null);
    setIsRotatingKeys(true);
    try {
      const result = await rotateCatalogWebhookKeys({ enabled: true });
      setNewCatalogSecret(result.secretKey);
    } catch (error) {
      setGlobalError(error instanceof Error ? error.message : "Failed to rotate webhook keys.");
    } finally {
      setIsRotatingKeys(false);
    }
  };

  const onConnect = async (provider: IntegrationProvider) => {
    setPendingProvider(provider);
    setGlobalError(null);
    window.location.href = `/api/integrations/social/${provider}/connect`;
  };

  const onDisconnect = async (provider: IntegrationProvider) => {
    setDisconnectingProvider(provider);
    setGlobalError(null);
    try {
      await disconnectIntegration({ provider });
    } catch (error) {
      setGlobalError(error instanceof Error ? error.message : `Failed to disconnect ${providerMeta[provider].title}.`);
    } finally {
      setDisconnectingProvider(null);
    }
  };

  const onChangeResponseMode = async (
    provider: IntegrationProvider,
    value: "comments" | "messages" | "both",
  ) => {
    setPendingProvider(provider);
    setGlobalError(null);
    try {
      const existing = integrations.find((item) => item.provider === provider);
      await upsertIntegration({
        provider,
        enabled: true,
        displayName: existing?.displayName || providerMeta[provider].title,
        accountId: existing?.accountId || providerDefaults[provider].accountId,
        apiBaseUrl: existing?.apiBaseUrl || providerDefaults[provider].apiBaseUrl,
        notes: existing?.notes || "Connected from social quick connect",
        responseMode: value,
      });
    } catch (error) {
      setGlobalError(error instanceof Error ? error.message : "Failed to update response mode.");
    } finally {
      setPendingProvider(null);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Integrations</h1>
        <p className="text-sm text-muted-foreground">
          Connect your social channels in one click. Your organization controls automation behavior from here.
        </p>
        <div className="pt-1">
          <Button asChild variant="outline" size="sm">
            <Link href="/integrations/guide">Open Implementation Guide</Link>
          </Button>
        </div>
      </section>

      {globalError ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {globalError}
        </div>
      ) : null}

      {oauthStatus === "success" ? (
        <div className="rounded-md border border-emerald-300/60 bg-emerald-100/60 px-3 py-2 text-sm text-emerald-800">
          {oauthProvider === "instagram" ? "Instagram" : "Facebook"} connected successfully
          {oauthMock ? " in development bypass mode." : " via OAuth."}
        </div>
      ) : null}

      {oauthStatus === "error" ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Failed to connect {oauthProvider === "instagram" ? "Instagram" : "Facebook"}.
          {oauthReason ? ` Reason: ${oauthReason.replaceAll("_", " ")}.` : " Please try again."}
        </div>
      ) : null}

      <section>
        <Card>
          <CardHeader>
            <CardTitle>Widget Integration</CardTitle>
            <CardDescription>
              Choose how each organization connects the widget: upload files only, or upload files plus backend API
              sync.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <Tabs defaultValue="files" className="w-full">
              <TabsList className="grid h-auto w-full grid-cols-1 gap-2 bg-transparent p-0 sm:grid-cols-2">
                <TabsTrigger value="files" className="h-auto rounded-lg border px-3 py-2 data-[state=active]:bg-muted">
                  Widget + File Upload
                </TabsTrigger>
                <TabsTrigger value="api" className="h-auto rounded-lg border px-3 py-2 data-[state=active]:bg-muted">
                  Widget + API Connect
                </TabsTrigger>
              </TabsList>

              <TabsContent value="files" className="space-y-3 pt-3">
                <p className="text-muted-foreground">
                  Use this mode when an organization wants to install the widget and upload product/support files
                  manually (CSV, Excel, PDF, etc.) without backend integration.
                </p>
                <div className="rounded-md border bg-muted/40 p-3">
                  <p className="text-xs font-medium text-foreground">Embed script (organization-scoped)</p>
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs">{embedSnippet}</pre>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => void copyText(embedSnippet)}>
                    Copy Embed Snippet
                  </Button>
                  <Button asChild type="button" variant="outline">
                    <Link href="/files">Go To Knowledge Base Upload</Link>
                  </Button>
                </div>
                {!orgId ? (
                  <p className="text-xs text-amber-700">
                    Select an active organization first, then copy the embed snippet with the correct organization id.
                  </p>
                ) : null}
              </TabsContent>

              <TabsContent value="api" className="space-y-3 pt-3">
                <p className="text-muted-foreground">
                  Use this mode when an organization wants the widget plus live catalog sync from its backend API.
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-foreground">Webhook endpoint</p>
                    <p className="break-all text-xs text-muted-foreground">{webhookEndpoint}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-foreground">Public key</p>
                    <p className="break-all text-xs text-muted-foreground">{catalogWebhookKeys?.publicKey ?? "Not generated"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-foreground">Secret key</p>
                    <p className="text-xs text-muted-foreground">
                      {newCatalogSecret ?? (catalogWebhookKeys?.hasSecret ? `••••${catalogWebhookKeys.secretSuffix ?? ""}` : "Not generated")}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => void onRotateCatalogKeys()} disabled={isRotatingKeys}>
                    {isRotatingKeys ? "Generating..." : "Generate / Rotate API Keys"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => void copyText(webhookCurl)}>
                    Copy cURL Example
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">{webhookCurl}</pre>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {sortedIntegrations.map((integration) => {
          const meta = providerMeta[integration.provider];
          const isConnected = integration.status === "connected";
          const isPending = pendingProvider === integration.provider;
          const isDisconnecting = disconnectingProvider === integration.provider;
          return (
            <Card key={integration.provider} className="gap-4">
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {integration.provider === "facebook" ? (
                        <Globe2Icon className="size-5 text-blue-600" />
                      ) : (
                        <CameraIcon className="size-5 text-pink-600" />
                      )}
                      {meta.title}
                    </CardTitle>
                    <CardDescription>{meta.description}</CardDescription>
                  </div>
                  <Badge variant={statusClass[integration.status]}>{integration.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-muted-foreground">
                <p>
                  {isConnected
                    ? `Your ${meta.title} channel is connected and ready.`
                    : `Click connect to authorize your ${meta.title} account with OAuth.`}
                </p>

                {isConnected ? (
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-foreground">Response Mode</label>
                    <select
                      className="border-input h-10 w-full rounded-md border bg-transparent px-3 text-sm"
                      value={integration.responseMode ?? "both"}
                      onChange={(event) =>
                        void onChangeResponseMode(
                          integration.provider,
                          event.target.value as "comments" | "messages" | "both",
                        )
                      }
                      disabled={isPending}
                    >
                      <option value="comments">Comments only</option>
                      <option value="messages">Messages only</option>
                      <option value="both">Comments and messages</option>
                    </select>
                  </div>
                ) : null}

                {integration.lastError ? (
                  <p className="text-destructive">Last error: {integration.lastError}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {isConnected ? (
                    <Button type="button" variant="secondary" disabled className="gap-1.5">
                      <CheckCircle2Icon className="size-4" />
                      Connected
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onClick={() => onConnect(integration.provider)}
                      disabled={isPending}
                      className="gap-1.5"
                    >
                      {integration.provider === "facebook" ? <Globe2Icon className="size-4" /> : <CameraIcon className="size-4" />}
                      {isPending ? "Redirecting..." : `Connect ${meta.title}`}
                    </Button>
                  )}

                  {isConnected ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void onDisconnect(integration.provider)}
                      disabled={isDisconnecting}
                      className="gap-1.5"
                    >
                      <UnplugIcon className="size-4" />
                      {isDisconnecting ? "Disconnecting..." : "Disconnect"}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="rounded-lg border bg-muted/20 p-4 text-sm text-muted-foreground">
        <p>
          Connect now uses OAuth callback flow. Configure your Facebook App credentials in environment variables to
          complete authorization.
        </p>
        <p className="mt-1">
          For local testing only, set <span className="font-semibold text-foreground">SOCIAL_OAUTH_DEV_MODE=true</span>
          to bypass Meta verification and simulate connected channels.
        </p>
      </section>
    </div>
  );
};

export default Page;
