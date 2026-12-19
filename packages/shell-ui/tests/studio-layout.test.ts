import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  clampStudioWidth,
  parseStudioWidth,
  STUDIO_DEFAULT_WIDTH,
  STUDIO_MAX_WIDTH,
  STUDIO_MIN_WIDTH,
} from "../src/shell/engine/studio";

describe("studio panel sizing", () => {
  it("clamps widths to the allowed range", () => {
    assert.equal(clampStudioWidth(200), STUDIO_MIN_WIDTH);
    assert.equal(clampStudioWidth(480.6), 481);
    assert.equal(clampStudioWidth(2000), STUDIO_MAX_WIDTH);
    assert.equal(clampStudioWidth(Number.NaN), STUDIO_DEFAULT_WIDTH);
  });

  it("parses stored widths with defaults", () => {
    assert.equal(parseStudioWidth(null), STUDIO_DEFAULT_WIDTH);
    assert.equal(parseStudioWidth(""), STUDIO_DEFAULT_WIDTH);
    assert.equal(parseStudioWidth("nope"), STUDIO_DEFAULT_WIDTH);
    assert.equal(parseStudioWidth("0"), STUDIO_DEFAULT_WIDTH);
    assert.equal(parseStudioWidth("540"), 540);
    assert.equal(parseStudioWidth("2000"), STUDIO_MAX_WIDTH);
  });
});
