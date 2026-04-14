import { createHmac, randomBytes } from "node:crypto";

export type SocialProvider = "facebook" | "instagram";

type OAuthStatePayload = {
  provider: SocialProvider;
  orgId: string;
  nonce: string;
  issuedAt: number;
};

function toBase64Url(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function fromBase64Url(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function getStateSecret() {
  const secret = process.env.SOCIAL_OAUTH_STATE_SECRET?.trim();
  if (!secret) {
    throw new Error("Missing SOCIAL_OAUTH_STATE_SECRET environment variable.");
  }
  return secret;
}

function signPayload(encodedPayload: string, secret: string) {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export function buildOAuthState(provider: SocialProvider, orgId: string) {
  const payload: OAuthStatePayload = {
    provider,
    orgId,
    nonce: randomBytes(12).toString("hex"),
    issuedAt: Date.now(),
  };

  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = signPayload(encodedPayload, getStateSecret());

  return `${encodedPayload}.${signature}`;
}

export function parseOAuthState(state: string, expectedProvider: SocialProvider) {
  const [encodedPayload, receivedSignature] = state.split(".");
  if (!encodedPayload || !receivedSignature) {
    throw new Error("Invalid OAuth state format.");
  }

  const expectedSignature = signPayload(encodedPayload, getStateSecret());
  if (expectedSignature !== receivedSignature) {
    throw new Error("Invalid OAuth state signature.");
  }

  const payload = JSON.parse(fromBase64Url(encodedPayload)) as OAuthStatePayload;

  if (payload.provider !== expectedProvider) {
    throw new Error("OAuth state provider mismatch.");
  }

  if (!payload.orgId) {
    throw new Error("OAuth state is missing organization context.");
  }

  const ageMs = Date.now() - payload.issuedAt;
  if (ageMs > 10 * 60 * 1000) {
    throw new Error("OAuth state expired. Retry connection.");
  }

  return payload;
}

export function getFacebookScopes(provider: SocialProvider) {
  const customScopes =
    provider === "facebook"
      ? process.env.FACEBOOK_OAUTH_SCOPES
      : process.env.INSTAGRAM_OAUTH_SCOPES;

  const normalizedCustomScopes = customScopes?.trim();
  if (normalizedCustomScopes && normalizedCustomScopes.length > 0) {
    return normalizedCustomScopes;
  }

  if (provider === "facebook") {
    // Required to list managed pages and retrieve a page access token for DM replies.
    return [
      "pages_show_list",
      "pages_read_engagement",
      "pages_manage_metadata",
      "pages_messaging",
    ].join(",");
  }

  // Keep Instagram default lightweight; teams can override with INSTAGRAM_OAUTH_SCOPES.
  return ["instagram_basic", "pages_show_list", "pages_read_engagement"].join(",");
}
