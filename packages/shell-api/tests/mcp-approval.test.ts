import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { mcpApprovalGate } from "../src/mcp/approval-gate";

describe("MCP destructive tool approval", () => {
  it("passes non-gated tools through", () => {
    assert.equal(mcpApprovalGate("create_project", { name: "X" }, {}), null);
  });

  it("returns an elicitation request before executing", () => {
    const gate = mcpApprovalGate(
      "archive_project",
      { workspaceId: "w1", projectId: "p1", token: "secret" },
      {},
    );
    assert.ok(gate && "inputRequests" in gate);
    const confirm = gate.inputRequests?.confirm;
    assert.equal(confirm?.method, "elicitation/create");
    assert.equal(String(confirm?.params.message).includes("[redacted]"), true);
    assert.equal(String(confirm?.params.message).includes("secret"), false);
  });

  it("executes only after accepted approval", () => {
    const accepted = mcpApprovalGate(
      "archive_project",
      { workspaceId: "w1", projectId: "p1" },
      {
        mcpReq: {
          inputResponses: {
            confirm: { action: "accept", content: { approve: true } },
          },
        },
      },
    );
    assert.equal(accepted, null);
    const declined = mcpApprovalGate(
      "archive_project",
      { workspaceId: "w1", projectId: "p1" },
      {
        mcpReq: {
          inputResponses: {
            confirm: { action: "decline" },
          },
        },
      },
    );
    assert.ok(declined && "isError" in declined);
    assert.equal(declined.isError, true);
  });
});
