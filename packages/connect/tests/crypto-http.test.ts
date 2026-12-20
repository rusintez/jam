import assert from "node:assert/strict";
import { test } from "vitest";
import {
  GoogleApiError,
  googleFetch,
  googleJson,
  googleText,
  googleUrl,
  sealSecret,
  unsealSecret,
} from "../src";
import { jsonResponse, mockFetch, textResponse } from "./helpers";

test("sealSecret round-trips with AAD and rejects tampering", async () => {
  const sealed = await sealSecret("master", "refresh-token", "account-1");
  assert.notEqual(sealed, "refresh-token");
  assert.equal(sealed.split(".").length, 2);
  assert.equal(
    await unsealSecret("master", sealed, "account-1"),
    "refresh-token",
  );
  await assert.rejects(() => unsealSecret("master", sealed, "account-2"));
  await assert.rejects(() => unsealSecret("other", sealed, "account-1"));
});

test("googleUrl adds defined query values only", () => {
  const url = googleUrl("https://www.googleapis.com", "/drive/v3/files", {
    q: "trashed = false",
    pageSize: 10,
    unused: undefined,
    empty: "",
  });
  const parsed = new URL(url);
  assert.equal(parsed.pathname, "/drive/v3/files");
  assert.equal(parsed.searchParams.get("q"), "trashed = false");
  assert.equal(parsed.searchParams.get("pageSize"), "10");
  assert.equal(parsed.searchParams.has("unused"), false);
  assert.equal(parsed.searchParams.has("empty"), false);
});

test("googleJson adds auth and JSON content types", async () => {
  const { fetchImpl, calls } = mockFetch(() => jsonResponse({ ok: true }));
  const result = await googleJson<{ ok: boolean }>(
    { accessToken: "tok", fetchImpl },
    "POST",
    "https://example.test/api",
    { hello: "world" },
  );
  assert.deepEqual(result, { ok: true });
  assert.equal(calls[0]?.headers.get("authorization"), "Bearer tok");
  assert.equal(calls[0]?.headers.get("content-type"), "application/json");
  assert.equal(calls[0]?.body, '{"hello":"world"}');
});

test("googleJson handles 204 responses", async () => {
  const { fetchImpl } = mockFetch(() => new Response(null, { status: 204 }));
  const result = await googleJson<undefined>(
    { accessToken: "tok", fetchImpl },
    "DELETE",
    "https://example.test/api",
  );
  assert.equal(result, undefined);
});

test("Google API errors include message, status and reason", async () => {
  const { fetchImpl } = mockFetch(() =>
    jsonResponse(
      {
        error: {
          message: "Insufficient Permission",
          errors: [{ reason: "insufficientPermissions" }],
        },
      },
      403,
    ),
  );
  await assert.rejects(
    () =>
      googleFetch(
        { accessToken: "tok", fetchImpl },
        { url: "https://example.test/api" },
      ),
    (error: unknown) => {
      assert.ok(error instanceof GoogleApiError);
      assert.equal(error.status, 403);
      assert.equal(error.reason, "insufficientPermissions");
      assert.equal(error.message, "Insufficient Permission");
      return true;
    },
  );
});

test("googleText returns raw export content", async () => {
  const { fetchImpl } = mockFetch(() => textResponse("hello", "text/plain"));
  const text = await googleText(
    { accessToken: "tok", fetchImpl },
    "https://example.test/export",
  );
  assert.equal(text, "hello");
});
