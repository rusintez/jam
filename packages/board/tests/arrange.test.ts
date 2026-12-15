import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { arrangePositions } from "../src/board/arrange";
import type { BoardDoc } from "../src/board/model";

const doc: BoardDoc = {
  version: 1,
  title: "Arrange",
  objects: {},
  connectors: [],
  sizes: {
    a: { width: 100, height: 50 },
    b: { width: 50, height: 100 },
    c: { width: 50, height: 50 },
  },
  order: ["a", "b", "c"],
};
const positions = {
  a: { x: 0, y: 0 },
  b: { x: 200, y: 100 },
  c: { x: 400, y: 300 },
};

describe("arrange positions", () => {
  it("aligns left", () => {
    const left = arrangePositions(["a", "b"], doc, positions, "left");
    assert.equal(left?.a?.x, 0);
    assert.equal(left?.b?.x, 0);
  });

  it("aligns vertical centers", () => {
    const middle = arrangePositions(["a", "b"], doc, positions, "middle");
    assert.equal(middle?.a?.y, 75);
    assert.equal(middle?.b?.y, 50);
  });

  it("distributes horizontal gaps", () => {
    const next = arrangePositions(
      ["a", "b", "c"],
      doc,
      positions,
      "distribute-x",
    );
    assert.deepEqual([next?.a?.x, next?.b?.x, next?.c?.x], [0, 225, 400]);
  });

  it("requires enough items", () => {
    assert.equal(arrangePositions(["a"], doc, positions, "left"), null);
    assert.equal(
      arrangePositions(["a", "b"], doc, positions, "distribute-x"),
      null,
    );
  });
});

describe("arrange remaining modes", () => {
  it("aligns right and horizontal centers", () => {
    const right = arrangePositions(["a", "b", "c"], doc, positions, "right");
    assert.deepEqual([right?.a?.x, right?.b?.x, right?.c?.x], [350, 400, 400]);
    const center = arrangePositions(["a", "b"], doc, positions, "center");
    assert.deepEqual([center?.a?.x, center?.b?.x], [75, 100]);
  });

  it("aligns top, bottom, and vertical centers", () => {
    const top = arrangePositions(["a", "b", "c"], doc, positions, "top");
    assert.deepEqual([top?.a?.y, top?.b?.y, top?.c?.y], [0, 0, 0]);
    const bottom = arrangePositions(["a", "b", "c"], doc, positions, "bottom");
    assert.deepEqual(
      [bottom?.a?.y, bottom?.b?.y, bottom?.c?.y],
      [300, 250, 300],
    );
    const middle = arrangePositions(["a", "b"], doc, positions, "middle");
    assert.deepEqual([middle?.a?.y, middle?.b?.y], [75, 50]);
  });

  it("distributes vertical gaps in order", () => {
    const next = arrangePositions(
      ["c", "a", "b"],
      doc,
      positions,
      "distribute-y",
    );
    assert.deepEqual([next?.a?.y, next?.b?.y, next?.c?.y], [0, 125, 300]);
  });

  it("uses width for x and height for y in distribution bounds", () => {
    const sized = {
      ...doc,
      sizes: {
        a: { width: 20, height: 200 },
        b: { width: 300, height: 10 },
        c: { width: 20, height: 20 },
      },
    };
    const input = {
      a: { x: 0, y: 0 },
      b: { x: 50, y: 10 },
      c: { x: 200, y: 150 },
    };
    assert.deepEqual(
      arrangePositions(["a", "b", "c"], sized, input, "distribute-x"),
      {
        a: { x: 0, y: 0 },
        b: { x: 25, y: 10 },
        c: { x: 330, y: 150 },
      },
    );
    assert.deepEqual(
      arrangePositions(["a", "b", "c"], sized, input, "distribute-y"),
      {
        a: { x: 0, y: 0 },
        b: { x: 50, y: 185 },
        c: { x: 200, y: 180 },
      },
    );
  });

  it("preserves other coordinates and untouched positions", () => {
    const custom = {
      ...doc,
      sizes: {
        a: { width: 150, height: 40 },
        b: { width: 50, height: 120 },
        c: { width: 80, height: 80 },
      },
    };
    const input = {
      a: { x: 10, y: 20 },
      b: { x: 100, y: 30 },
      c: { x: 300, y: 200 },
      extra: { x: 7, y: 8 },
    };
    const xResult = arrangePositions(
      ["a", "b", "c"],
      custom,
      input,
      "distribute-x",
    );
    assert.deepEqual(xResult, {
      a: { x: 10, y: 20 },
      b: { x: 205, y: 30 },
      c: { x: 300, y: 200 },
      extra: { x: 7, y: 8 },
    });
    const yResult = arrangePositions(
      ["a", "b", "c"],
      custom,
      input,
      "distribute-y",
    );
    assert.deepEqual(yResult, {
      a: { x: 10, y: 20 },
      b: { x: 100, y: 70 },
      c: { x: 300, y: 200 },
      extra: { x: 7, y: 8 },
    });
    const left = arrangePositions(["a", "b"], custom, input, "left");
    assert.deepEqual(left, {
      a: { x: 10, y: 20 },
      b: { x: 10, y: 30 },
      c: { x: 300, y: 200 },
      extra: { x: 7, y: 8 },
    });
  });

  it("ignores ids without position or size", () => {
    const sparse = {
      ...positions,
      b: undefined,
    } as never;
    assert.equal(arrangePositions(["a", "b"], doc, sparse, "left"), null);
    const noSize = { ...doc, sizes: { ...doc.sizes, b: undefined } } as never;
    assert.equal(arrangePositions(["a", "b"], noSize, positions, "left"), null);
  });
});
