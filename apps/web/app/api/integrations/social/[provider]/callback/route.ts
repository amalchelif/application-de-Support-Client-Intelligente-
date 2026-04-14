import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { auth } from "@clerk/nextjs/server";
import { api } from "@workspace/backend/_generated/api";
import { parseOAuthState, type SocialProvider } from "@/lib/social-oauth";

const FACEBOOK_GRAPH_VERSION = "v22.0";

function normalizeProvider(value: string): SocialProvider | null {
  if (value === "facebook" || value === "instagram") return value;
  return null;
}

function safeReason(value: string) {
  return encodeURIComponent(value.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 64));
}

async function exchangeCodeForAccessToken(params: {
  code: string;
  redirectUri: string;
}) {
  const clientId = process.env.FACEBOOK_APP_ID?.trim();
  const clientSecret = process.env.FACEBOOK_APP_SECRET?.trim();

  if (!clientId || !clientSecret) {
    throw new Error("Missing Facebook OAuth environment variables.");
  }

  const tokenUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/oauth/access_token`);
  tokenUrl.searchParams.set("client_id", clientId);
  tokenUrl.searchParams.set("client_secret", clientSecret);
  tokenUrl.searchParams.set("redirect_uri", params.redirectUri);
  tokenUrl.searchParams.set("code", params.code);

  const response = await fetch(tokenUrl.toString(), {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`OAuth token exchange failed: ${details}`);
  }

  const json = (await response.json()) as { access_token?: string };
  if (!json.access_token) {
    throw new Error("OAuth token exchange did not return access token.");
  }

  return json.access_token;
}

async function fetchSocialProfile(params: {
  provider: SocialProvider;
  accessToken: string;
}) {
  const profileUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me`);
  if (params.provider === "facebook") {
    profileUrl.searchParams.set("fields", "id,name");
  } else {
    profileUrl.searchParams.set("fields", "id,username");
  }
  profileUrl.searchParams.set("access_token", params.accessToken);

  const profileResponse = await fetch(profileUrl.toString(), {
    method: "GET",
    cache: "no-store",
  });

  if (!profileResponse.ok) {
    return {
      accountId: params.provider,
      displayName: params.provider === "facebook" ? "Facebook" : "Instagram",
    };
  }

  const profile = (await profileResponse.json()) as { id?: string; name?: string; username?: string };

  return {
    accountId: profile.id || params.provider,
    displayName:
      profile.name ||
      profile.username ||
      (params.provider === "facebook" ? "Facebook" : "Instagram"),
  };
}

type FacebookPageConnection = {
  pageId: string;
  pageName: string;
  pageAccessToken: string;
};

async function fetchFacebookPageConnections(userAccessToken: string): Promise<FacebookPageConnection[]> {
  const pagesUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me/accounts`);
  pagesUrl.searchParams.set("fields", "id,name,access_token");
  pagesUrl.searchParams.set("limit", "50");
  pagesUrl.searchParams.set("access_token", userAccessToken);

  const response = await fetch(pagesUrl.toString(), {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Unable to fetch Facebook pages. ${details}`);
  }

  const json = (await response.json()) as {
    data?: Array<{ id?: string; name?: string; access_token?: string }>;
  };

  const pages = (json.data ?? [])
    .filter((item): item is { id: string; name?: string; access_token: string } =>
      Boolean(item?.id && item?.access_token),
    )
    .map((item) => ({
      pageId: item.id,
      pageName: item.name?.trim() || "Facebook Page",
      pageAccessToken: item.access_token,
    }));

  if (pages.length === 0) {
    throw new Error(
      "No Facebook Page access token found. Ensure this login account is Page admin/editor and reconnect after granting pages_show_list and pages_messaging permissions.",
    );
  }

  return pages;
}

async function ensureFacebookPageWebhookSubscription(params: {
  pageId: string;
  pageAccessToken: string;
}) {
  const subscribedFields =
    process.env.FACEBOOK_WEBHOOK_SUBSCRIBED_FIELDS?.trim() || "messages,messaging_postbacks,feed";

  const subscribeUrl = new URL(
    `https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/${params.pageId}/subscribed_apps`,
  );
  subscribeUrl.searchParams.set("subscribed_fields", subscribedFields);
  subscribeUrl.searchParams.set("access_token", params.pageAccessToken);

  const response = await fetch(subscribeUrl.toString(), {
    method: "POST",
    cache: "no-store",
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(
      `Failed to subscribe app to Facebook Page webhook fields. ${details}`,
    );
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider: rawProvider } = await context.params;
  const provider = normalizeProvider(rawProvider);

  if (!provider) {
    return NextResponse.redirect(new URL("/integrations?oauth=error&reason=unsupported_provider", request.url));
  }

  const url = new URL(request.url);

  const providerError = url.searchParams.get("error") || url.searchParams.get("error_reason");
  if (providerError) {
    return NextResponse.redirect(
      new URL(`/integrations?oauth=error&provider=${provider}&reason=${safeReason(providerError)}`, request.url),
    );
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return NextResponse.redirect(
      new URL(`/integrations?oauth=error&provider=${provider}&reason=missing_code_or_state`, request.url),
    );
  }

  const { userId, orgId, getToken } = await auth();
  if (!userId || !orgId) {
    return NextResponse.redirect(new URL("/integrations?oauth=error&reason=unauthorized", request.url));
  }

  try {
    const parsed = parseOAuthState(state, provider);
    if (parsed.orgId !== orgId) {
      throw new Error("Organization mismatch.");
    }

    const callbackUrl = new URL(
      `/api/integrations/social/${provider}/callback`,
      request.url,
    ).toString();

    const accessToken = await exchangeCodeForAccessToken({
      code,
      redirectUri: callbackUrl,
    });

    const profile = await fetchSocialProfile({
      provider,
      accessToken,
    });

    let connectedAccountId = profile.accountId;
    let connectedDisplayName = profile.displayName;
    let connectedSecretToken = accessToken;

    const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
    if (!convexUrl) {
      throw new Error("Missing NEXT_PUBLIC_CONVEX_URL.");
    }

    const token = (await getToken({ template: "convex" })) ?? (await getToken());
    if (!token) {
      throw new Error("Unable to obtain Convex auth token for OAuth callback.");
    }

    const convex = new ConvexHttpClient(convexUrl);
    convex.setAuth(token);

    if (provider === "facebook") {
      const pageConnections = await fetchFacebookPageConnections(accessToken);
      const subscribedPages: FacebookPageConnection[] = [];
      let lastSubscribeError: unknown = null;

      for (const pageConnection of pageConnections) {
        try {
          await ensureFacebookPageWebhookSubscription({
            pageId: pageConnection.pageId,
            pageAccessToken: pageConnection.pageAccessToken,
          });
          subscribedPages.push(pageConnection);
        } catch (error) {
          lastSubscribeError = error;
        }
      }

      if (subscribedPages.length === 0) {
        if (lastSubscribeError instanceof Error) {
          throw lastSubscribeError;
        }
        throw new Error("Failed to subscribe Facebook Page webhook fields.");
      }

      const primaryPage = subscribedPages[0];
      if (!primaryPage) {
        throw new Error("Failed to resolve a primary Facebook Page after webhook subscription.");
      }
      connectedAccountId = primaryPage.pageId;
      connectedDisplayName = primaryPage.pageName;
      connectedSecretToken = primaryPage.pageAccessToken;

      try {
        await convex.mutation((api as any).private.integrations.syncSocialCredentials, {
          provider: "facebook",
          enabled: true,
          credentials: subscribedPages.map((item) => ({
            publicKey: item.pageId,
            secretKey: item.pageAccessToken,
          })),
        });
      } catch {
        // Keep OAuth connect successful with primary-page credentials if this sync call fails.
      }
    }

    await convex.mutation((api as any).private.integrations.upsert, {
      provider,
      enabled: true,
      displayName: connectedDisplayName,
      accountId: connectedAccountId,
      apiBaseUrl: "https://graph.facebook.com",
      notes: `Connected via OAuth callback on ${new Date().toISOString()}`,
      responseMode: "both",
      secretToken: connectedSecretToken,
    });

    return NextResponse.redirect(new URL(`/integrations?oauth=success&provider=${provider}`, request.url));
  } catch (error) {
    const reason = error instanceof Error ? safeReason(error.message) : "oauth_callback_failed";
    return NextResponse.redirect(
      new URL(`/integrations?oauth=error&provider=${provider}&reason=${reason}`, request.url),
    );
  }
}
