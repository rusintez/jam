import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { wrapIconSvg } from "../src/icon-surface";

const svg = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';

describe("icon surface", () => {
  it("leaves transparent icons untouched", () => {
    assert.equal(wrapIconSvg(svg, "transparent"), svg);
  });

  it("leaves invalid SVG untouched", () => {
    assert.equal(wrapIconSvg("not an svg", "card"), "not an svg");
  });

  it("wraps card icons with padding and a surface", () => {
    const wrapped = wrapIconSvg(svg, "card");
    assert.match(wrapped, /<rect/);
    assert.match(wrapped, /x="14" y="14" width="68" height="68"/);
    assert.match(wrapped, /viewBox="0 0 24 24"/);
  });
});
