import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  clampSidebarWidth,
  parseSidebarWidth,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from "../src/shell/engine/sidebar";

describe("sidebar sizing", () => {
  it("clamps widths to the allowed range", () => {
    assert.equal(clampSidebarWidth(200), SIDEBAR_MIN_WIDTH);
    assert.equal(clampSidebarWidth(300.4), 300);
    assert.equal(clampSidebarWidth(999), SIDEBAR_MAX_WIDTH);
    assert.equal(clampSidebarWidth(Number.NaN), SIDEBAR_DEFAULT_WIDTH);
  });

  it("parses stored widths with defaults", () => {
    assert.equal(parseSidebarWidth(null), SIDEBAR_DEFAULT_WIDTH);
    assert.equal(parseSidebarWidth(""), SIDEBAR_DEFAULT_WIDTH);
    assert.equal(parseSidebarWidth("oops"), SIDEBAR_DEFAULT_WIDTH);
    assert.equal(parseSidebarWidth("0"), SIDEBAR_DEFAULT_WIDTH);
    assert.equal(parseSidebarWidth("320"), 320);
    assert.equal(parseSidebarWidth("999"), SIDEBAR_MAX_WIDTH);
  });
});
