import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { ShellServiceError } from "../src/mcp/service/core";
import { workspaceImageUrl } from "../src/db/rows";
import { normalizeProjectName } from "../src/mcp/service/manage-projects";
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

  it("builds versioned image URLs only when a key exists", () => {
    assert.equal(workspaceImageUrl({ id: "ws-1", image_key: null }), null);
    assert.equal(
      workspaceImageUrl({
        id: "ws 1",
        image_key: "workspace-images/ws 1/a",
        image_updated_at: 42,
      }),
      "/api/shell/workspaces/ws%201/image?v=42",
    );
  });

  it("rejects empty and oversized names", () => {
    assert.throws(() => normalizeWorkspaceName("   "), isBadRequest);
    assert.throws(() => normalizeWorkspaceName("x".repeat(81)), isBadRequest);
    assert.equal(normalizeWorkspaceName("x".repeat(80)).length, 80);
  });

  it("normalizes project names", () => {
    assert.equal(normalizeProjectName("  Launch  "), "Launch");
    assert.throws(() => normalizeProjectName(" "), isBadRequest);
    assert.throws(() => normalizeProjectName("x".repeat(81)), isBadRequest);
  });
});
