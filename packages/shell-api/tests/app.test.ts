import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { app } from "../src/app";

const env = {
  SHELL_APP_ORIGIN: "http://localhost:5175",
} as never;

describe("shell api app", () => {
  it("answers health checks", async () => {
    const response = await app.request("/api/health", {}, env);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
  });

  it("returns json 404 and allows configured origins", async () => {
    const response = await app.request(
      "/api/missing",
      { headers: { origin: "http://localhost:5175" } },
      env,
    );
    assert.equal(response.status, 404);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      "http://localhost:5175",
    );
    assert.deepEqual(await response.json(), { error: "Not found" });
  });

  it("reports auth providers", async () => {
    const response = await app.request("/api/auth/providers", {}, {
      SHELL_APP_ORIGIN: "http://localhost:5175",
      ENVIRONMENT: "production",
    } as never);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { google: false, dev: false });
  });
});

describe("shell api auth boundaries", () => {
  it("rejects unauthenticated MCP requests", async () => {
    const response = await app.request(
      "/api/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      },
      { SHELL_APP_ORIGIN: "http://localhost:5175" } as never,
    );
    assert.equal(response.status, 401);
    assert.equal(
      response.headers.get("www-authenticate"),
      'Bearer realm="shell"',
    );
  });

  it("protects MCP token routes", async () => {
    const response = await app.request("/api/shell/mcp-tokens", {}, {
      SHELL_APP_ORIGIN: "http://localhost:5175",
    } as never);
    assert.equal(response.status, 401);
  });

  it("rejects unauthenticated shell requests", async () => {
    const response = await app.request("/api/shell/me", {}, {
      SHELL_APP_ORIGIN: "http://localhost:5175",
    } as never);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Unauthorized" });
  });

  it("rejects disallowed origins", async () => {
    const response = await app.request(
      "/api/health",
      { headers: { origin: "https://evil.example" } },
      { SHELL_APP_ORIGIN: "http://localhost:5175" } as never,
    );
    assert.equal(response.headers.get("access-control-allow-origin"), null);
  });
});
