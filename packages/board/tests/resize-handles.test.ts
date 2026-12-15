import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  resizeGroupBounds,
  resizeGroupLayout,
  resizeImageRect,
} from "../src/board/engine/resize";

const bounds = { x: 80, y: 80, width: 160, height: 80 };

describe("side resize handles", () => {
  it("changes only the relevant dimension and offset for edges", () => {
    assert.deepEqual(
      resizeGroupBounds({ bounds, handle: "n", dx: 40, dy: 24 }),
      {
        x: 80,
        y: 104,
        width: 160,
        height: 56,
      },
    );
    assert.deepEqual(
      resizeGroupBounds({ bounds, handle: "s", dx: 40, dy: 24 }),
      {
        x: 80,
        y: 80,
        width: 160,
        height: 104,
      },
    );
    assert.deepEqual(
      resizeGroupBounds({ bounds, handle: "e", dx: 24, dy: 40 }),
      {
        x: 80,
        y: 80,
        width: 184,
        height: 80,
      },
    );
    assert.deepEqual(
      resizeGroupBounds({ bounds, handle: "w", dx: -16, dy: 40 }),
      {
        x: 64,
        y: 80,
        width: 176,
        height: 80,
      },
    );
  });

  it("moves child items and reports the resized axis", () => {
    const layout = resizeGroupLayout({
      bounds,
      items: [{ id: "a", x: 80, y: 80, width: 160, height: 80 }],
      handle: "n",
      dx: 32,
      dy: 24,
    });
    assert.equal(layout.handleX, false);
    assert.deepEqual(layout.positions.a, { x: 80, y: 104 });
    assert.deepEqual(layout.sizes.a, { width: 160, height: 56 });
  });

  it("keeps image aspect ratio and ignores orthogonal drift", () => {
    const position = { x: 80, y: 80 };
    const size = { width: 118, height: 118 };
    const right = resizeImageRect({
      position,
      size,
      handle: "e",
      dx: 24,
      dy: 0,
    });
    assert.deepEqual(
      resizeImageRect({ position, size, handle: "e", dx: 24, dy: 100 }),
      right,
    );
    assert.equal(right.x, 80);
    assert.equal(right.y, 80);
    assert.equal(right.width, 144);
    assert.equal(right.height, 144);

    const bottom = resizeImageRect({
      position,
      size,
      handle: "s",
      dx: 0,
      dy: 24,
    });
    assert.deepEqual(
      resizeImageRect({ position, size, handle: "s", dx: 100, dy: 24 }),
      bottom,
    );
    assert.equal(bottom.x, 80);
    assert.equal(bottom.y, 80);
    assert.equal(bottom.width, 144);
    assert.equal(bottom.height, 144);

    const top = resizeImageRect({
      position,
      size,
      handle: "n",
      dx: 100,
      dy: 24,
    });
    assert.equal(top.x, 80);
    assert.equal(top.height, 96);
    assert.equal(top.width, 96);
    assert.equal(top.y, 104);

    const left = resizeImageRect({
      position,
      size,
      handle: "w",
      dx: 24,
      dy: 100,
    });
    assert.equal(left.x, 104);
    assert.equal(left.y, 80);
    assert.equal(left.width, 96);
    assert.equal(left.height, 96);
  });
});
