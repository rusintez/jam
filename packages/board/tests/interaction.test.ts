import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { boardInteraction } from "../src/board/interaction";

const base = {
  editing: null,
  connecting: null,
  reconnecting: null,
  creating: null,
  lasso: null,
  moving: null,
  settling: null,
};

describe("board interaction projection", () => {
  it("is idle with no draft", () => {
    assert.deepEqual(boardInteraction(base), { mode: "idle" });
  });

  it("prioritizes editing, reconnect, connect, and create", () => {
    assert.deepEqual(
      boardInteraction({
        ...base,
        editing: "a",
        connecting: {
          fromId: "a",
          fromSide: "e",
          x: 1,
          y: 2,
          targetId: "b",
          targetSide: "w",
        },
        creating: { kind: "sticky", x: 0, y: 0, width: 10, height: 10 },
      }),
      { mode: "editing", id: "a" },
    );
    assert.deepEqual(
      boardInteraction({
        ...base,
        connecting: {
          fromId: "a",
          fromSide: "e",
          x: 1,
          y: 2,
          targetId: "b",
          targetSide: "w",
        },
      }),
      { mode: "connecting", targetId: "b" },
    );
    assert.deepEqual(
      boardInteraction({
        ...base,
        reconnecting: {
          id: "c",
          end: "to",
          x: 0,
          y: 0,
          targetId: null,
          targetSide: null,
        },
      }),
      { mode: "reconnecting", connectorId: "c", end: "to" },
    );
  });

  it("reports moving before settling and lasso", () => {
    assert.deepEqual(
      boardInteraction({
        ...base,
        moving: { keys: ["a"], dx: 0, dy: 0 },
        settling: { keys: ["a"], dx: 0, dy: 0 },
        lasso: { x: 0, y: 0, width: 0, height: 0 },
      }),
      { mode: "lasso" },
    );
    assert.deepEqual(
      boardInteraction({ ...base, moving: { keys: ["a"], dx: 0, dy: 0 } }),
      { mode: "moving" },
    );
  });
});
