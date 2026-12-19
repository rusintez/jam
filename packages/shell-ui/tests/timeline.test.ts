import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { IThreadMessage, IThreadRun } from "@uikit/shell-api/contracts";
import {
  buildTimelineRows,
  dayKeyOf,
  dayLabelOf,
  estimateTimelineRow,
  mergeThreadMessages,
} from "../src/shell/engine/timeline";

const message = (
  id: string,
  seq: number,
  createdAt: number,
): IThreadMessage => ({
  id,
  threadId: "t1",
  seq,
  authorKind: "user",
  authorId: "u1",
  authorName: "Ada",
  parts: [{ type: "text", text: id }],
  runId: null,
  createdAt,
});

describe("thread timeline engine", () => {
  it("groups messages by local day with stable row keys", () => {
    const today = new Date(2026, 11, 19, 12, 0).getTime();
    const yesterday = new Date(2026, 11, 18, 12, 0).getTime();
    const older = new Date(2025, 0, 2, 12, 0).getTime();
    const rows = buildTimelineRows(
      [
        message("m1", 1, older),
        message("m2", 2, yesterday),
        message("m3", 3, today),
      ],
      null,
      today,
    );
    assert.deepEqual(
      rows.map(row => row.key),
      [
        `day:${dayKeyOf(older)}`,
        "message:m1",
        `day:${dayKeyOf(yesterday)}`,
        "message:m2",
        `day:${dayKeyOf(today)}`,
        "message:m3",
      ],
    );
    const days = rows.filter(row => row.kind === "day");
    assert.equal(days.length, 3);
    assert.equal(days[1]?.label, "Yesterday");
    assert.equal(days[2]?.label, "Today");
    assert.equal(dayLabelOf(today, today), "Today");
  });
});

describe("thread timeline run rows", () => {
  it("appends the active run under the current day", () => {
    const run: IThreadRun = {
      id: "r1",
      threadId: "t1",
      requestId: "req",
      status: "running",
      startedAt: new Date(2026, 11, 19, 13, 0).getTime(),
      finishedAt: null,
      error: null,
      parts: [],
    };
    const rows = buildTimelineRows([], run, run.startedAt);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.kind, "day");
    assert.equal(rows[1]?.kind, "run");
    assert.equal(rows[1]?.key, "run:r1");
    assert.equal(estimateTimelineRow(rows[1]), 180);
  });
});

describe("thread timeline merging", () => {
  it("merges older and newer messages without duplicates, sorted by seq", () => {
    const older = [message("a", 1, 10), message("b", 2, 20)];
    const newer = [message("b", 2, 20), message("c", 3, 30)];
    assert.deepEqual(
      mergeThreadMessages(older, newer).map(item => item.id),
      ["a", "b", "c"],
    );
    const updated = mergeThreadMessages(older, [message("b", 2, 25)]);
    assert.equal(updated[1]?.createdAt, 25);
  });
});
