import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { withLatestRun, type IEventRow } from "../src/event-history";

const row = (seq: number, kind = "tool"): IEventRow => ({
  seq,
  kind,
  data: "{}",
  created_at: seq,
});

describe("event history", () => {
  it("keeps the latest run when it falls outside the window", () => {
    const run = row(1, "run");
    assert.deepEqual(
      withLatestRun([row(2), row(3)], run).map(item => item.seq),
      [1, 2, 3],
    );
  });

  it("does not duplicate a run already present", () => {
    const rows = [row(1, "run"), row(2)];
    assert.equal(withLatestRun(rows, rows[0]), rows);
  });

  it("handles missing run data", () => {
    const rows = [row(1)];
    assert.equal(withLatestRun(rows), rows);
  });
});
