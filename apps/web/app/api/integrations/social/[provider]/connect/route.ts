import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { auth } from "@clerk/nextjs/server";
import { api } from "@workspace/backend/_generated/api";
import { buildOAuthState, getFacebookScopes, type SocialProvider } from "@/lib/social-oauth";

const FACEBOOK_GRAPH_VERSION = "v22.0";

function normalizeProvider(value: string): SocialProvider | null {
  if (value === "facebook" || value === "instagram") return value;
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider: rawProvider } = await context.params;
  const provider = normalizeProvider(rawProvider);

  if (!provider) {
    return NextResponse.json({ error: "Unsupported provider." }, { status: 400 });
  }

  const { userId, orgId, getToken } = await auth();
  if (!userId || !orgId) {
    return NextResponse.redirect(new URL("/integrations?oauth=error&reason=unauthorized", request.url));
  }

  const isDevBypassEnabled = process.env.SOCIAL_OAUTH_DEV_MODE?.trim() === "true";
  if (isDevBypassEnabled) {
    try {
      const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
      if (!convexUrl) {
        throw new Error("Missing NEXT_PUBLIC_CONVEX_URL");
      }

      const token = (await getToken({ template: "convex" })) ?? (await getToken());
      if (!token) {
        throw new Error("Unable to obtain auth token");
      }

      const convex = new ConvexHttpClient(convexUrl);
      convex.setAuth(token);

      await convex.mutation((api as any).private.integrations.upsert, {
        provider,
        enabled: true,
        displayName: provider === "facebook" ? "Facebook (Dev)" : "Instagram (Dev)",
        accountId: `dev-${provider}-${orgId.slice(0, 8)}`,
        apiBaseUrl: "https://graph.facebook.com",
        notes: "Connected via SOCIAL_OAUTH_DEV_MODE bypass.",
        responseMode: "both",
        secretToken: `dev_mock_token_${Date.now()}`,
      });

      return NextResponse.redirect(
        new URL(`/integrations?oauth=success&provider=${provider}&mock=1`, request.url),
      );
    } catch (error) {
      return NextResponse.redirect(
        new URL(`/integrations?oauth=error&provider=${provider}&reason=${encodeURIComponent(error instanceof Error ? error.message : "dev_connect_failed")}`, request.url),
      );
    }
  }

  const clientId = process.env.FACEBOOK_APP_ID?.trim();
  if (!clientId) {
    return NextResponse.redirect(
      new URL("/integrations?oauth=error&reason=missing_facebook_app_id", request.url),
    );
  }

  let state: string;
  try {
    state = buildOAuthState(provider, orgId);
  } catch {
    return NextResponse.redirect(
      new URL("/integrations?oauth=error&reason=missing_state_secret", request.url),
    );
  }

  const callbackUrl = new URL(
    `/api/integrations/social/${provider}/callback`,
    request.url,
  ).toString();

  const oauthUrl = new URL(`https://www.facebook.com/${FACEBOOK_GRAPH_VERSION}/dialog/oauth`);
  oauthUrl.searchParams.set("client_id", clientId);
  oauthUrl.searchParams.set("redirect_uri", callbackUrl);
  oauthUrl.searchParams.set("response_type", "code");

  if (provider === "facebook") {
    const configId = process.env.FACEBOOK_LOGIN_CONFIG_ID?.trim();

    if (configId) {
      // In Facebook Login for Business, permissions come from config_id.
      // Sending scope in this mode can trigger "Invalid Scopes" for some app setups.
      oauthUrl.searchParams.set("config_id", configId);

      const forceScopeWithConfig = process.env.FACEBOOK_FORCE_SCOPE_WITH_CONFIG_ID?.trim() === "true";
      if (forceScopeWithConfig) {
        oauthUrl.searchParams.set("scope", getFacebookScopes(provider));
      }
    } else {
      oauthUrl.searchParams.set("scope", getFacebookScopes(provider));
    }
  } else {
    oauthUrl.searchParams.set("scope", getFacebookScopes(provider));
  }

  oauthUrl.searchParams.set("state", state);

  return NextResponse.redirect(oauthUrl);
}
