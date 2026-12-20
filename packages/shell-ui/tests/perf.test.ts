import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  PERF_STATS_STORAGE_KEY,
  readPerfStatsVisible,
  writePerfStatsVisible,
  type IPerfStatsStorage,
} from "../src/shell/engine/perf";

const memoryStorage = (seed: Record<string, string> = {}) => {
  const values = new Map(Object.entries(seed));
  const storage: IPerfStatsStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
  return { storage, values };
};

describe("perf stats preference", () => {
  it("defaults to hidden and restores a stored preference", () => {
    const empty = memoryStorage();
    assert.equal(readPerfStatsVisible(empty.storage), false);
    writePerfStatsVisible(empty.storage, true);
    assert.equal(empty.values.get(PERF_STATS_STORAGE_KEY), "1");
    assert.equal(readPerfStatsVisible(empty.storage), true);
    writePerfStatsVisible(empty.storage, false);
    assert.equal(readPerfStatsVisible(empty.storage), false);
  });

  it("ignores unavailable or failing storage", () => {
    assert.equal(readPerfStatsVisible(null), false);
    const failing: IPerfStatsStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    assert.equal(readPerfStatsVisible(failing), false);
    assert.doesNotThrow(() => writePerfStatsVisible(failing, true));
  });
});
