import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { COLORS, TEXT_COLORS, type BoardObject } from "../src/board/model";
import { menuStateOf } from "../src/board/selection/selection-menu-state";

const objectOf = (overrides: Partial<BoardObject>): BoardObject => ({
  id: "object",
  kind: "rect",
  text: "",
  color: "shape-blue-tint",
  ...overrides,
});

describe("selection menu state", () => {
  it("uses the shared shape color and its border", () => {
    const state = menuStateOf([objectOf({ id: "a" }), objectOf({ id: "b" })]);
    assert.equal(state.palette, "shape");
    assert.equal(state.activeColor, "shape-blue-tint");
    assert.equal(state.colorMixed, false);
    assert.equal(state.colorSpec?.fill, COLORS["shape-blue-tint"].fill);
    assert.equal(state.colorSpec?.border, COLORS["shape-blue-tint"].border);
    assert.equal(state.colorLabel, "Fill color");
  });

  it("reports a mixed shape color", () => {
    const state = menuStateOf([
      objectOf({ id: "a", color: "shape-blue-tint" }),
      objectOf({ id: "b", color: "shape-red-tint" }),
    ]);
    assert.equal(state.activeColor, null);
    assert.equal(state.colorMixed, true);
    assert.equal(state.colorSpec, null);
  });

  it("uses text ink and no border for text selections", () => {
    const state = menuStateOf([
      objectOf({ id: "a", kind: "text", textColor: "yellow" }),
      objectOf({ id: "b", kind: "text", textColor: "yellow" }),
    ]);
    assert.equal(state.palette, "text");
    assert.equal(state.activeColor, "yellow");
    assert.equal(state.colorSpec?.fill, TEXT_COLORS.yellow.ink);
    assert.equal(state.colorSpec?.border, undefined);
    assert.equal(state.colorLabel, "Text color");
  });

  it("uses the sticker palette and label", () => {
    const state = menuStateOf([
      objectOf({ id: "a", kind: "sticky", color: "sticker-yellow" }),
      objectOf({ id: "b", kind: "sticky", color: "sticker-yellow" }),
    ]);
    assert.equal(state.palette, "sticker");
    assert.equal(state.activeColor, "sticker-yellow");
    assert.equal(state.colorSpec?.fill, COLORS["sticker-yellow"].fill);
    assert.equal(state.colorLabel, "Sticker color");
  });

  it("handles text without a color", () => {
    const state = menuStateOf([objectOf({ kind: "text" })]);
    assert.equal(state.palette, "text");
    assert.equal(state.activeColor, null);
    assert.equal(state.colorSpec, null);
  });

  it("handles a missing stored color defensively", () => {
    const object = {
      ...objectOf({ id: "a" }),
      color: undefined,
    } as unknown as BoardObject;
    const state = menuStateOf([object]);
    assert.equal(state.activeColor, null);
    assert.equal(state.colorSpec, null);
    assert.equal(state.colorMixed, false);
  });

  it("keeps the shared alignment and font size", () => {
    const state = menuStateOf([
      objectOf({ id: "a", align: "left", fontSize: "l" }),
      objectOf({ id: "b", align: "left", fontSize: "l" }),
    ]);
    assert.equal(state.activeAlign, "left");
    assert.equal(state.sizeable, true);
    assert.equal(state.activeFont, "l");
  });

  it("drops alignment and font size when the values differ", () => {
    const state = menuStateOf([
      objectOf({ id: "a", align: "left", fontSize: "l" }),
      objectOf({ id: "b", align: "right", fontSize: "m" }),
    ]);
    assert.equal(state.activeAlign, null);
    assert.equal(state.activeFont, null);
  });

  it("marks non-image objects as styleable", () => {
    const image = menuStateOf([objectOf({ kind: "image" })]);
    assert.equal(image.hasObjectStyle, false);
    assert.equal(image.sizeable, false);
    assert.equal(image.activeFont, null);
    assert.equal(
      menuStateOf([objectOf({ kind: "image" }), objectOf({ kind: "rect" })])
        .hasObjectStyle,
      true,
    );
    assert.equal(menuStateOf([]).hasObjectStyle, false);
    assert.equal(
      menuStateOf([objectOf({ kind: "section" })]).hasObjectStyle,
      false,
    );
  });
});
