import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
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

describe("pending save validation and failures", () => {
  afterEach(() => {
    clearPendingSave("doc-test");
    vi.restoreAllMocks();
  });

  it("rejects partial payloads", () => {
    localStorage.setItem(
      "uikit-board-pending-v1:doc-test",
      JSON.stringify({ base: doc, local: doc, baseRev: 1 }),
    );
    assert.equal(readPendingSave("doc-test"), null);
    localStorage.setItem(
      "uikit-board-pending-v1:doc-test",
      JSON.stringify({ base: doc, local: doc, baseRev: "1", savedAt: 1 }),
    );
    assert.equal(readPendingSave("doc-test"), null);
  });

  it("returns null when storage is empty", () => {
    assert.equal(readPendingSave("missing"), null);
  });

  it("swallows quota and removal failures", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    assert.doesNotThrow(() =>
      writePendingSave("doc-test", {
        base: doc,
        local: doc,
        baseRev: 1,
        savedAt: 1,
      }),
    );
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("denied");
    });
    assert.doesNotThrow(() => clearPendingSave("doc-test"));
  });

  it("no-ops when localStorage is unavailable", () => {
    vi.stubGlobal("localStorage", undefined);
    assert.equal(readPendingSave("doc-test"), null);
    assert.doesNotThrow(() =>
      writePendingSave("doc-test", {
        base: doc,
        local: doc,
        baseRev: 1,
        savedAt: 1,
      }),
    );
    assert.doesNotThrow(() => clearPendingSave("doc-test"));
    vi.unstubAllGlobals();
  });
});
