import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { toolInputText } from "../src/board/tool-input";

describe("tool input formatting", () => {
  it("handles missing input without throwing", () => {
    assert.equal(toolInputText(undefined), "");
  });

  it("formats object input and clips long strings", () => {
    assert.equal(toolInputText({ x: 1 }), '{\n  "x": 1\n}');
    assert.equal(toolInputText("x".repeat(5_000)).length, 4_000);
  });
});
