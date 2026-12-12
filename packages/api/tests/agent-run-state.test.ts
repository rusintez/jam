import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  AGENT_RUN_STATUSES,
  canFinalizeRun,
  isRunningRun,
  isTerminalRun,
} from "../src/agent-run-state";

describe("agent run status machine", () => {
  it("only finalizes rows that are still running", () => {
    assert.equal(canFinalizeRun("running"), true);
    for (const status of AGENT_RUN_STATUSES.filter(
      status => status !== "running",
    )) {
      assert.equal(canFinalizeRun(status), false, status);
    }
  });

  it("classifies running and terminal states", () => {
    assert.equal(isRunningRun("running"), true);
    assert.equal(isTerminalRun("timeout"), true);
    assert.equal(isTerminalRun("aborted"), true);
    assert.equal(isTerminalRun("recovered"), true);
  });
});
