import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { AgentErrorBoundary } from "../src/board/agent-boundary";

describe("agent error boundary", () => {
  it("derives a failed state from an error", () => {
    assert.deepEqual(AgentErrorBoundary.getDerivedStateFromError(), {
      failed: true,
    });
  });
});
