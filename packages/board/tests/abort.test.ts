import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { timeoutSignal } from "../src/board/abort";

describe("timeout signal", () => {
  it("returns a signal when supported", () => {
    const signal = timeoutSignal(1_000);
    assert.ok(signal === undefined || signal instanceof AbortSignal);
  });
});
