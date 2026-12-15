import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import { clampPopoverToViewport } from "../src/board/selection/menu-clamp";

const rect = (overrides: Partial<DOMRect>): DOMRect => ({
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  toJSON: () => ({}),
  ...overrides,
});

const setViewport = (width: number, height: number) => {
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    value: width,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    configurable: true,
    value: height,
  });
};

afterEach(() => {
  Reflect.deleteProperty(document.documentElement, "clientWidth");
  Reflect.deleteProperty(document.documentElement, "clientHeight");
});

describe("selection popover placement", () => {
  it("flips a menu upward when it would fall below the viewport", () => {
    setViewport(390, 480);
    const group = document.createElement("div");
    const trigger = document.createElement("button");
    trigger.getBoundingClientRect = () =>
      rect({ top: 400, bottom: 436, left: 100, right: 142 });
    const menu = document.createElement("div");
    menu.getBoundingClientRect = () =>
      rect({
        top: 442,
        bottom: 608,
        left: 100,
        right: 200,
        width: 100,
        height: 166,
      });
    Object.defineProperty(menu, "scrollHeight", { value: 166 });
    group.append(trigger, menu);
    clampPopoverToViewport(menu);
    assert.equal(menu.getAttribute("data-placement"), "up");
    assert.equal(menu.style.maxHeight, "");
  });

  it("caps the height when the flipped menu still does not fit", () => {
    setViewport(390, 480);
    const group = document.createElement("div");
    const trigger = document.createElement("button");
    trigger.getBoundingClientRect = () =>
      rect({ top: 250, bottom: 286, left: 100, right: 142 });
    const menu = document.createElement("div");
    menu.getBoundingClientRect = () =>
      rect({
        top: 242,
        bottom: 608,
        left: 100,
        right: 300,
        width: 200,
        height: 366,
      });
    Object.defineProperty(menu, "scrollHeight", { value: 366 });
    group.append(trigger, menu);
    clampPopoverToViewport(menu);
    assert.equal(menu.getAttribute("data-placement"), "up");
    assert.equal(menu.style.maxHeight, "236px");
    assert.equal(menu.style.overflowY, "auto");
  });

  it("shifts the menu horizontally into the viewport", () => {
    setViewport(390, 480);
    const group = document.createElement("div");
    const trigger = document.createElement("button");
    trigger.getBoundingClientRect = () =>
      rect({ top: 100, bottom: 136, left: 360, right: 388 });
    const menu = document.createElement("div");
    menu.getBoundingClientRect = () =>
      rect({
        top: 142,
        bottom: 300,
        left: 360,
        right: 480,
        width: 120,
        height: 158,
      });
    Object.defineProperty(menu, "scrollHeight", { value: 158 });
    group.append(trigger, menu);
    clampPopoverToViewport(menu);
    assert.equal(menu.style.transform, "translateX(-98px)");
    assert.equal(menu.style.maxHeight, "");
  });
});
