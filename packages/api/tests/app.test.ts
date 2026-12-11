import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { app } from "../src/app";
import type { Env } from "../src/env";

const env = {
  ENVIRONMENT: "production",
} as unknown as Env;

describe("api app", () => {
  it("serves health", async () => {
    const response = await app.request("/api/health");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
  });

  it("fails closed when auth is not configured", async () => {
    const response = await app.request("/api/docs", {}, env);
    assert.equal(response.status, 500);
  });
});
