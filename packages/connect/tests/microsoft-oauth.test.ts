import assert from "node:assert/strict";
import { test } from "vitest";
import {
  buildMicrosoftAuthUrl,
  exchangeMicrosoftCode,
  fetchMicrosoftUserInfo,
  MicrosoftOAuthError,
  refreshMicrosoftToken,
} from "../src";
import { jsonResponse, mockFetch } from "./helpers";

const config = {
  clientId: "client-id",
  clientSecret: "client-secret",
  redirectUri: "https://example.test/callback",
  tenant: "common",
};

test("buildMicrosoftAuthUrl requests Graph scopes and consent", () => {
  const url = new URL(buildMicrosoftAuthUrl(config, { state: "state-1" }));
  assert.equal(
    url.origin + url.pathname,
    "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  );
  assert.equal(url.searchParams.get("client_id"), "client-id");
  assert.equal(url.searchParams.get("redirect_uri"), config.redirectUri);
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("response_mode"), "query");
  assert.equal(url.searchParams.get("prompt"), "consent");
  assert.equal(url.searchParams.get("state"), "state-1");
  const scope = url.searchParams.get("scope") ?? "";
  for (const expected of [
    "offline_access",
    "User.Read",
    "Mail.ReadWrite",
    "Mail.Send",
    "Calendars.ReadWrite",
    "Files.ReadWrite",
  ]) {
    assert.ok(scope.includes(expected), `missing scope ${expected}`);
  }
});

test("exchangeMicrosoftCode posts the code and parses tokens", async () => {
  const { fetchImpl, calls } = mockFetch(() =>
    jsonResponse({
      access_token: "access-1",
      refresh_token: "refresh-1",
      expires_in: 3600,
      scope: "User.Read Mail.ReadWrite",
      token_type: "Bearer",
    }),
  );
  const tokens = await exchangeMicrosoftCode(config, "code-1", fetchImpl);
  assert.equal(tokens.accessToken, "access-1");
  assert.equal(tokens.refreshToken, "refresh-1");
  assert.deepEqual(tokens.scopes, ["User.Read", "Mail.ReadWrite"]);
  assert.equal(
    calls[0]?.url,
    "https://login.microsoftonline.com/common/oauth2/v2.0/token",
  );
  assert.ok(calls[0]?.body.includes("grant_type=authorization_code"));
  assert.ok(calls[0]?.body.includes("code=code-1"));
});

test("Microsoft token errors surface status and code", async () => {
  const { fetchImpl } = mockFetch(() =>
    jsonResponse(
      {
        error: "invalid_grant",
        error_description: "Refresh token has expired",
      },
      400,
    ),
  );
  await assert.rejects(
    () => refreshMicrosoftToken(config, "expired", fetchImpl),
    (error: unknown) => {
      assert.ok(error instanceof MicrosoftOAuthError);
      assert.equal(error.code, "invalid_grant");
      assert.equal(error.status, 400);
      return true;
    },
  );
});

test("fetchMicrosoftUserInfo reads Graph profile and falls back to UPN", async () => {
  const { fetchImpl, calls } = mockFetch(() =>
    jsonResponse({
      id: "ms-1",
      displayName: "Work User",
      mail: null,
      userPrincipalName: "Work@Example.com",
    }),
  );
  const profile = await fetchMicrosoftUserInfo("access-1", fetchImpl);
  assert.deepEqual(profile, {
    id: "ms-1",
    email: "work@example.com",
    name: "Work User",
  });
  assert.equal(calls[0]?.headers.get("authorization"), "Bearer access-1");
});

test("fetchMicrosoftUserInfo rejects missing email", async () => {
  const { fetchImpl } = mockFetch(() => jsonResponse({ id: "ms-1" }));
  await assert.rejects(() => fetchMicrosoftUserInfo("access-1", fetchImpl));
});
