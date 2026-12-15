import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  clampContextWidth,
  CONTEXT_DEFAULT_WIDTH,
  CONTEXT_MAX_WIDTH,
  CONTEXT_MIN_WIDTH,
  parseContextWidth,
} from "../src/shell/engine/context";

describe("context panel sizing", () => {
  it("clamps widths to the allowed range", () => {
    assert.equal(clampContextWidth(200), CONTEXT_MIN_WIDTH);
    assert.equal(clampContextWidth(320.6), 321);
    assert.equal(clampContextWidth(999), CONTEXT_MAX_WIDTH);
    assert.equal(clampContextWidth(Number.NaN), CONTEXT_DEFAULT_WIDTH);
  });

  it("parses stored widths with defaults", () => {
    assert.equal(parseContextWidth(null), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth(""), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth("nope"), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth("0"), CONTEXT_DEFAULT_WIDTH);
    assert.equal(parseContextWidth("330"), 330);
    assert.equal(parseContextWidth("999"), CONTEXT_MAX_WIDTH);
  });
});
