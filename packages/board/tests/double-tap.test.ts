import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { registerTouchTap } from "../src/board/engine/double-tap";
import { createTouchState } from "../src/board/engine/touch-state";

describe("touch double tap", () => {
  it("detects a second tap for the same key within the window", () => {
    const touch = createTouchState();
    assert.equal(registerTouchTap(touch, "a", "touch", 1000), false);
    assert.equal(registerTouchTap(touch, "a", "touch", 1300), true);
    assert.equal(touch.lastTap, null);
  });

  it("resets on slow taps, different keys, and ignores mouse", () => {
    const touch = createTouchState();
    assert.equal(registerTouchTap(touch, "a", "touch", 1000), false);
    assert.equal(registerTouchTap(touch, "b", "touch", 1100), false);
    assert.equal(registerTouchTap(touch, "b", "touch", 1700), false);
    assert.deepEqual(touch.lastTap, { id: "b", time: 1700 });
    assert.equal(registerTouchTap(touch, "b", "mouse", 1750), false);
    assert.deepEqual(touch.lastTap, { id: "b", time: 1700 });
    assert.equal(registerTouchTap(touch, "b", "pen", 1780), true);
  });
});
