import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { shellViewportStyle } from "../src/shell/engine/viewport";

describe("shell viewport sizing", () => {
  it("uses full viewport height for installed iOS standalone apps when the keyboard is closed", () => {
    assert.deepEqual(
      shellViewportStyle({
        visualHeight: 873,
        innerHeight: 932,
        offsetTop: 0,
        standalone: true,
      }),
      { height: "100vh", top: "0px" },
    );
    assert.deepEqual(
      shellViewportStyle({
        visualHeight: 873,
        innerHeight: 873,
        offsetTop: 0,
        standalone: true,
      }),
      { height: "100vh", top: "0px" },
    );
  });

  it("tracks the visual viewport when a keyboard-focused input has equal inner/visual heights", () => {
    assert.deepEqual(
      shellViewportStyle({
        visualHeight: 596,
        innerHeight: 596,
        screenHeight: 932,
        offsetTop: 0,
        standalone: true,
        keyboardFocused: true,
      }),
      { height: "596px", top: "0px" },
    );
  });
});

describe("shell viewport keyboard focus", () => {
  it("stops keyboard sizing when the keyboard closes while input stays focused", () => {
    assert.deepEqual(
      shellViewportStyle({
        visualHeight: 874,
        innerHeight: 874,
        screenHeight: 874,
        offsetTop: 0,
        standalone: true,
        keyboardFocused: true,
      }),
      { height: "100vh", top: "0px" },
    );
  });

  it("tracks the visual viewport while the standalone keyboard is open", () => {
    assert.deepEqual(
      shellViewportStyle({
        visualHeight: 512.4,
        innerHeight: 932,
        offsetTop: 18.2,
        standalone: true,
      }),
      { height: "512px", top: "18px" },
    );
  });
});

describe("shell viewport browser sizing", () => {
  it("keeps visual viewport sizing for browser and embedded modes", () => {
    assert.deepEqual(
      shellViewportStyle({
        visualHeight: 780,
        innerHeight: 932,
        offsetTop: 12,
        standalone: false,
      }),
      { height: "780px", top: "12px" },
    );
  });
});
