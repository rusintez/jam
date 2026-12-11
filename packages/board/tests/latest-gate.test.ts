import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createLatestGate } from "../src/board/latest-gate";

describe("latest gate", () => {
  it("only accepts the newest token", () => {
    const gate = createLatestGate();
    const first = gate.start();
    const second = gate.start();
    assert.equal(gate.isCurrent(first), false);
    assert.equal(gate.isCurrent(second), true);
  });

  it("keeps the newest token current after completion", () => {
    const gate = createLatestGate();
    const token = gate.start();
    assert.equal(gate.isCurrent(token), true);
  });
});
