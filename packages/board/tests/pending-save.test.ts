import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import {
  clearPendingSave,
  readPendingSave,
  writePendingSave,
} from "../src/board/pending-save";
import type { BoardStateDoc } from "../src/board/model";

const doc: BoardStateDoc = {
  doc: {
    version: 1,
    title: "Board",
    objects: {},
    connectors: [],
    sizes: {},
    order: [],
  },
  positions: {},
};

describe("pending save storage", () => {
  afterEach(() => clearPendingSave("doc-test"));

  it("round trips a pending save", () => {
    writePendingSave("doc-test", {
      base: doc,
      local: doc,
      baseRev: 3,
      savedAt: 10,
    });
    assert.deepEqual(readPendingSave("doc-test"), {
      base: doc,
      local: doc,
      baseRev: 3,
      savedAt: 10,
    });
  });

  it("ignores corrupt storage", () => {
    localStorage.setItem("uikit-board-pending-v1:doc-test", "{");
    assert.equal(readPendingSave("doc-test"), null);
  });

  it("clears pending storage", () => {
    writePendingSave("doc-test", {
      base: doc,
      local: doc,
      baseRev: 1,
      savedAt: 2,
    });
    clearPendingSave("doc-test");
    assert.equal(readPendingSave("doc-test"), null);
  });
});
