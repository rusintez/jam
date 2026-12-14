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
