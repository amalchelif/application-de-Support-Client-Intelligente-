"use client";

import { type ChangeEvent, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@workspace/backend/_generated/api";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";

const Page = () => {
  const files = useQuery(api.private.files.getMany, {}) ?? [];
  const billing = useQuery((api as any).private.billingStore.getOne, {}) as
    | {
        isPro: boolean;
      }
    | undefined;
  const uploadFile = useAction(api.private.filesUpload.addFile);
  const searchKnowledge = useAction(api.private.files.searchKnowledge);
  const deleteFile = useAction(api.private.files.deleteOne);
  const catalogWebhookKeys = useQuery((api as any).private.integrations.getCatalogWebhookKeys, {}) as
    | {
        publicKey: string | null;
        hasSecret: boolean;
        secretSuffix: string | null;
        enabled: boolean;
      }
    | undefined;
  const rotateCatalogWebhookKeys = useMutation((api as any).private.integrations.rotateCatalogWebhookKeys);

  const [isUploading, setIsUploading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchText, setSearchText] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [newCatalogSecret, setNewCatalogSecret] = useState<string | null>(null);
  const [isRotatingKeys, setIsRotatingKeys] = useState(false);
  const isPro = billing?.isPro ?? false;

  const readyCount = useMemo(
    () => files.filter((file) => file.ragStatus === "ready").length,
    [files],
  );

  const onUploadChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;
    if (!isPro) {
      setUploadError("Knowledge Base indexing is a Pro feature. Upgrade in Plans & Billing.");
      return;
    }

    setIsUploading(true);
    setUploadError("");
    try {
      for (const file of Array.from(selectedFiles)) {
        const bytes = await file.arrayBuffer();

        try {
          await uploadFile({
            filename: file.name,
            mimetype: file.type || "application/octet-stream",
            bytes,
            category: "knowledge-base",
          });
        } catch (error) {
          setUploadError(
            error instanceof Error ? error.message : "Failed to upload one or more files.",
          );
        }
      }
      event.target.value = "";
    } finally {
      setIsUploading(false);
    }
  };

  const onSearch = async () => {
    if (!searchInput.trim()) return;
    if (!isPro) {
      setUploadError("Knowledge Base search test is a Pro feature. Upgrade in Plans & Billing.");
      return;
    }

    setIsSearching(true);
    try {
      const result = await searchKnowledge({
        query: searchInput.trim(),
        limit: 5,
      });
      setSearchText(result.text || "No relevant context found.");
    } finally {
      setIsSearching(false);
    }
  };

  const onDelete = async (fileId: string) => {
    if (!isPro) {
      setUploadError("Knowledge Base file management is a Pro feature. Upgrade in Plans & Billing.");
      return;
    }
    setDeletingId(fileId);
    setUploadError("");
    try {
      await deleteFile({ fileId: fileId as never });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Failed to delete file.");
    } finally {
      setDeletingId(null);
    }
  };

  const onRotateCatalogKeys = async () => {
    if (!isPro) {
      setUploadError("Knowledge Base API connect is a Pro feature. Upgrade in Plans & Billing.");
      return;
    }
    setUploadError("");
    setIsRotatingKeys(true);
    try {
      const result = await rotateCatalogWebhookKeys({ enabled: true });
      setNewCatalogSecret(result.secretKey);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Failed to rotate webhook keys.");
    } finally {
      setIsRotatingKeys(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setUploadError("Clipboard copy failed. Please copy manually.");
    }
  };

  const webhookEndpoint = typeof window === "undefined"
    ? "https://<your-convex-site>/webhooks/catalog"
    : `${process.env.NEXT_PUBLIC_CONVEX_URL?.replace(".cloud", ".site") ?? "https://<your-convex-site>"}/webhooks/catalog`;

  const webhookCurl = `curl -X POST "${webhookEndpoint}" \\
  -H "content-type: application/json" \\
  -H "x-widget-public-key: ${catalogWebhookKeys?.publicKey ?? "<public-key>"}" \\
  -H "x-widget-delivery-id: delivery_123" \\
  -H "x-widget-timestamp: 1712345678" \\
  -H "x-widget-signature: sha256=<hmac_of_timestamp_dot_raw_body>" \\
  -H "x-widget-secret-key: ${newCatalogSecret ?? "<secret-key>"}" \\
  -d '{"source":"shopify","products":[{"externalId":"sku-1","name":"Sneaker A","sku":"SN-A","stock":12,"price":89,"currency":"USD","status":"active"}]}'`;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Knowledge Base</h1>
        <p className="text-sm text-muted-foreground">
          Manage RAG data in one place: upload files or connect your backend API for live catalog sync.
        </p>
        {!isPro ? (
          <p className="text-sm text-amber-700">
            Pro plan required for indexing, retrieval test, and file management.
          </p>
        ) : null}
      </section>

      <section className="space-y-3 rounded-lg border bg-background p-4">
        <Tabs defaultValue="upload" className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-1 gap-2 bg-transparent p-0 sm:grid-cols-2">
            <TabsTrigger
              value="upload"
              className="h-auto rounded-lg border px-3 py-2 data-[state=active]:bg-muted"
            >
              Upload Files
            </TabsTrigger>
            <TabsTrigger
              value="api"
              className="h-auto rounded-lg border px-3 py-2 data-[state=active]:bg-muted"
            >
              API Connect
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="space-y-3 pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <Input
                type="file"
                multiple
                accept=".pdf,.html,.htm,.txt,.md,.csv,.xls,.xlsx,image/*"
                onChange={onUploadChange}
                disabled={isUploading || !isPro}
                className="max-w-lg"
              />
              <Button disabled={isUploading || !isPro} type="button" variant="outline">
                {isUploading ? "Uploading and indexing..." : "Select files"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Supported: PDF, HTML, TXT/MD, CSV, XLS/XLSX, images. Indexed files: {readyCount} / {files.length}
            </p>
          </TabsContent>

          <TabsContent value="api" className="space-y-4 pt-3">
            <p className="text-sm text-muted-foreground">
              Connect your backend by sending product and stock updates to the webhook endpoint below.
            </p>
            <p className="text-xs text-muted-foreground">
              Recommended: send signed requests with delivery id + timestamp + HMAC signature. Legacy secret-key header
              remains accepted unless strict mode is enabled server-side.
            </p>
            <div className="grid gap-3 text-sm md:grid-cols-2">
              <div>
                <p className="text-muted-foreground">Webhook endpoint</p>
                <p className="font-medium break-all">{webhookEndpoint}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Public key</p>
                <p className="font-medium break-all">{catalogWebhookKeys?.publicKey ?? "Not generated"}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Secret key</p>
                <p className="font-medium">
                  {newCatalogSecret ?? (catalogWebhookKeys?.hasSecret ? `••••${catalogWebhookKeys.secretSuffix ?? ""}` : "Not generated")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={onRotateCatalogKeys} disabled={isRotatingKeys || !isPro}>
                {isRotatingKeys ? "Generating..." : "Generate / Rotate Keys"}
              </Button>
              <Button type="button" variant="outline" onClick={() => void copyText(webhookCurl)}>
                Copy cURL Example
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">{webhookCurl}</pre>
          </TabsContent>
        </Tabs>

        {uploadError ? <p className="text-xs text-destructive">{uploadError}</p> : null}
      </section>

      <section className="space-y-3 rounded-lg border bg-background p-4">
        <h2 className="text-sm font-medium">RAG Search Test</h2>
        <div className="flex flex-col gap-3 md:flex-row">
          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Ask a question to test retrieval..."
          />
          <Button type="button" onClick={onSearch} disabled={isSearching || !searchInput.trim() || !isPro}>
            {isSearching ? "Searching..." : "Search"}
          </Button>
        </div>
        <div className="max-h-64 overflow-auto rounded-md border bg-muted/40 p-3 text-sm">
          {searchText || "Search context will appear here."}
        </div>
      </section>

      <section className="space-y-3 rounded-lg border bg-background p-4">
        <h2 className="text-sm font-medium">Uploaded Files</h2>
        <div className="space-y-2">
          {files.length === 0 ? (
            <p className="text-sm text-muted-foreground">No files uploaded yet.</p>
          ) : (
            files.map((file) => (
              <div
                key={file._id}
                className="flex items-center justify-between rounded-md border p-3 text-sm"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate font-medium">{file.filename}</p>
                  <p className="text-xs text-muted-foreground">{file.mimetype}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border px-2 py-1 text-xs">
                    {file.ragStatus}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={deletingId === file._id || !isPro}
                    onClick={() => onDelete(file._id)}
                  >
                    {deletingId === file._id ? "Deleting..." : "Delete"}
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

export default Page;
