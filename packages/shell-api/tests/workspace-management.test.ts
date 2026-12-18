import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { ShellServiceError } from "../src/mcp/service/core";
import { normalizeWorkspaceName } from "../src/workspaces/management";

const isBadRequest = (error: unknown) =>
  error instanceof ShellServiceError && error.status === 400;

describe("normalizeWorkspaceName", () => {
  it("trims valid names", () => {
    assert.equal(
      normalizeWorkspaceName("  Acme Production  "),
      "Acme Production",
    );
  });

  it("rejects empty and oversized names", () => {
    assert.throws(() => normalizeWorkspaceName("   "), isBadRequest);
    assert.throws(() => normalizeWorkspaceName("x".repeat(81)), isBadRequest);
    assert.equal(normalizeWorkspaceName("x".repeat(80)).length, 80);
  });
});
