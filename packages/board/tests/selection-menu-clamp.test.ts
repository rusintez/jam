import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import {
  clampColorMenuToViewport,
  clampToolbarToViewport,
} from "../src/board/selection/menu-clamp";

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
  vi.restoreAllMocks();
  Reflect.deleteProperty(document.documentElement, "clientWidth");
  Reflect.deleteProperty(document.documentElement, "clientHeight");
});

describe("selection menu clamping", () => {
  it("centers a toolbar that already fits", () => {
    setViewport(500, 500);
    const toolbar = document.createElement("div");
    toolbar.getBoundingClientRect = () =>
      rect({ width: 200, left: 150, right: 350 });
    clampToolbarToViewport(toolbar, 1);
    assert.equal(toolbar.style.left, "50%");
    assert.equal(toolbar.style.width, "");
  });

  it("shifts a toolbar that overflows on either side", () => {
    setViewport(500, 500);
    const right = document.createElement("div");
    right.getBoundingClientRect = () =>
      rect({ width: 200, left: 400, right: 600 });
    clampToolbarToViewport(right, 2);
    assert.equal(right.style.left, "calc(50% - 54px)");

    const left = document.createElement("div");
    left.getBoundingClientRect = () =>
      rect({ width: 200, left: -20, right: 180 });
    clampToolbarToViewport(left, 1);
    assert.equal(left.style.left, "calc(50% + 28px)");
  });

  it("narrows a toolbar wider than the viewport and re-measures it", () => {
    setViewport(200, 500);
    const toolbar = document.createElement("div");
    const measure = vi
      .fn()
      .mockReturnValueOnce(rect({ width: 300, left: 0, right: 300 }))
      .mockReturnValueOnce(rect({ width: 100, left: 0, right: 100 }));
    toolbar.getBoundingClientRect = measure;
    clampToolbarToViewport(toolbar, 1);
    assert.equal(measure.mock.calls.length, 2);
    assert.equal(toolbar.style.width, "184px");
    assert.equal(toolbar.style.left, "calc(50% + 8px)");
  });

  it("falls back to zoom 1 when zoom is zero", () => {
    setViewport(500, 500);
    const toolbar = document.createElement("div");
    toolbar.getBoundingClientRect = () =>
      rect({ width: 200, left: 400, right: 600 });
    clampToolbarToViewport(toolbar, 0);
    assert.equal(toolbar.style.left, "calc(50% - 108px)");
  });

  it("clears stale color menu positioning when it fits", () => {
    setViewport(500, 500);
    const menu = document.createElement("div");
    menu.style.transform = "translateX(9px)";
    menu.style.maxHeight = "300px";
    menu.getBoundingClientRect = () =>
      rect({ top: 100, width: 100, height: 50, left: 100, right: 200 });
    clampColorMenuToViewport(menu);
    assert.equal(menu.style.transform, "");
    assert.equal(menu.style.maxHeight, "");
  });

  it("shifts a color menu that overflows on either side", () => {
    setViewport(500, 500);
    const right = document.createElement("div");
    right.getBoundingClientRect = () =>
      rect({ top: 100, width: 100, height: 50, left: 500, right: 600 });
    clampColorMenuToViewport(right);
    assert.equal(right.style.transform, "translateX(-108px)");

    const left = document.createElement("div");
    left.getBoundingClientRect = () =>
      rect({ top: 100, width: 100, height: 50, left: -20, right: 80 });
    clampColorMenuToViewport(left);
    assert.equal(left.style.transform, "translateX(28px)");
  });

  it("caps the color menu height to the available space", () => {
    setViewport(500, 300);
    const menu = document.createElement("div");
    menu.getBoundingClientRect = () =>
      rect({ top: 100, width: 100, height: 250, left: 100, right: 200 });
    clampColorMenuToViewport(menu);
    assert.equal(menu.style.maxHeight, "192px");
  });

  it("keeps a minimum color menu height", () => {
    setViewport(500, 200);
    const menu = document.createElement("div");
    menu.getBoundingClientRect = () =>
      rect({ top: 150, width: 100, height: 100, left: 100, right: 200 });
    clampColorMenuToViewport(menu);
    assert.equal(menu.style.maxHeight, "160px");
  });
});
