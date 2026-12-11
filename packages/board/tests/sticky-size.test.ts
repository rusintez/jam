import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  stickyContentWidth,
  stickyHeightForText,
  stickyHeightForTextHeight,
} from "../src/board/sticky-size";

describe("sticky size", () => {
  it("reserves horizontal padding", () => {
    assert.equal(stickyContentWidth(200), 160);
    assert.equal(stickyContentWidth(120), 80);
    assert.equal(stickyContentWidth(40), 20);
    assert.equal(stickyContentWidth(Number.NaN), 20);
  });

  it("never goes below the minimum height", () => {
    assert.equal(stickyHeightForTextHeight(0), 120);
    assert.equal(stickyHeightForTextHeight(-20), 120);
    assert.equal(stickyHeightForTextHeight(Number.NaN), 120);
  });

  it("grows when the available width gets narrower", () => {
    const measure = (_html: string | undefined, _text: string, width: number) =>
      width < 120 ? 200 : 60;
    const narrow = stickyHeightForText(undefined, "text", 120, 16, measure);
    const wide = stickyHeightForText(undefined, "text", 300, 16, measure);
    assert.ok(narrow > wide);
  });

  it("snaps wrapped text height up to the grid", () => {
    assert.equal(stickyHeightForTextHeight(24), 120);
    assert.equal(stickyHeightForTextHeight(89), 136);
    assert.equal(stickyHeightForTextHeight(90), 136);
  });
});
