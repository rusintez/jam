import assert from "node:assert/strict";
import { test } from "vitest";
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  GoogleOAuthError,
  refreshGoogleToken,
  revokeGoogleToken,
} from "../src";
import { jsonResponse, mockFetch } from "./helpers";

const config = {
  clientId: "client-id",
  clientSecret: "client-secret",
  redirectUri: "https://example.test/callback",
};

test("buildGoogleAuthUrl requests offline access and consent", () => {
  const url = new URL(
    buildGoogleAuthUrl(config, {
      state: "state-1",
      includeGrantedScopes: true,
    }),
  );
  assert.equal(
    url.origin + url.pathname,
    "https://accounts.google.com/o/oauth2/v2/auth",
  );
  assert.equal(url.searchParams.get("client_id"), "client-id");
  assert.equal(url.searchParams.get("redirect_uri"), config.redirectUri);
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("prompt"), "consent");
  assert.equal(url.searchParams.get("state"), "state-1");
  assert.equal(url.searchParams.get("include_granted_scopes"), "true");
  const scope = url.searchParams.get("scope") ?? "";
  assert.ok(scope.includes("https://www.googleapis.com/auth/gmail.labels"));
  assert.ok(scope.includes("https://www.googleapis.com/auth/gmail.send"));
  assert.ok(scope.includes("https://www.googleapis.com/auth/drive.file"));
});

test("exchangeGoogleCode posts the authorization code", async () => {
  const { fetchImpl, calls } = mockFetch(() =>
    jsonResponse({
      access_token: "access-1",
      refresh_token: "refresh-1",
      expires_in: 3600,
      scope: "openid https://www.googleapis.com/auth/drive.file",
      token_type: "Bearer",
    }),
  );
  const tokens = await exchangeGoogleCode(config, "code-1", fetchImpl);
  assert.equal(tokens.accessToken, "access-1");
  assert.equal(tokens.refreshToken, "refresh-1");
  assert.deepEqual(tokens.scopes, [
    "openid",
    "https://www.googleapis.com/auth/drive.file",
  ]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://oauth2.googleapis.com/token");
  assert.ok(calls[0]?.body.includes("grant_type=authorization_code"));
  assert.ok(calls[0]?.body.includes("code=code-1"));
});

test("token errors surface status and code", async () => {
  const { fetchImpl } = mockFetch(() =>
    jsonResponse(
      { error: "invalid_grant", error_description: "Token has been revoked" },
      400,
    ),
  );
  await assert.rejects(
    () => refreshGoogleToken(config, "expired", fetchImpl),
    (error: unknown) => {
      assert.ok(error instanceof GoogleOAuthError);
      assert.equal(error.code, "invalid_grant");
      assert.equal(error.status, 400);
      return true;
    },
  );
});

test("revokeGoogleToken reports network and HTTP failures", async () => {
  const ok = mockFetch(() => new Response(null, { status: 200 }));
  assert.equal(await revokeGoogleToken("tok", ok.fetchImpl), true);
  const failed = mockFetch(() => new Response(null, { status: 400 }));
  assert.equal(await revokeGoogleToken("tok", failed.fetchImpl), false);
  const throwing = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  assert.equal(await revokeGoogleToken("tok", throwing), false);
});

test("fetchGoogleUserInfo returns verified profile", async () => {
  const { fetchImpl, calls } = mockFetch(() =>
    jsonResponse({
      sub: "g-1",
      email: "User@Example.com",
      email_verified: true,
      name: "User",
      picture: "https://example.test/p.png",
    }),
  );
  const profile = await fetchGoogleUserInfo("access-1", fetchImpl);
  assert.deepEqual(profile, {
    id: "g-1",
    email: "user@example.com",
    name: "User",
    picture: "https://example.test/p.png",
  });
  assert.equal(calls[0]?.headers.get("authorization"), "Bearer access-1");
});

test("fetchGoogleUserInfo rejects unverified emails", async () => {
  const { fetchImpl } = mockFetch(() =>
    jsonResponse({
      sub: "g-1",
      email: "user@example.com",
      email_verified: false,
    }),
  );
  await assert.rejects(() => fetchGoogleUserInfo("access-1", fetchImpl));
});
