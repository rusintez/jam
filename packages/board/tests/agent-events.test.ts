import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  eventsForDoc,
  isAgentRunning,
  latestRunStartedAt,
  mergeLiveEvents,
  type IEventBuffer,
} from "../src/board/agent-events";
import type { IAgentEvent } from "../src/board/agent-turns";

const event = (seq: number): IAgentEvent => ({
  seq,
  kind: "tool",
  data: {},
  createdAt: seq,
});

describe("live event buffer", () => {
  it("starts fresh for a new document", () => {
    const current: IEventBuffer = { docId: "old", events: [event(1)] };
    assert.deepEqual(mergeLiveEvents(current, "new", [event(9)]), {
      docId: "new",
      events: [event(9)],
    });
  });

  it("ignores duplicate sequence numbers", () => {
    const current: IEventBuffer = { docId: "doc", events: [event(1)] };
    const next = mergeLiveEvents(current, "doc", [event(1), event(2)]);
    assert.deepEqual(
      next.events.map(item => item.seq),
      [1, 2],
    );
  });
});

describe("event dedupe", () => {
  it("deduplicates within one incoming batch", () => {
    const next = mergeLiveEvents({ events: [] }, "doc", [
      event(1),
      event(1),
      event(2),
    ]);
    assert.deepEqual(
      next.events.map(item => item.seq),
      [1, 2],
    );
  });

  it("appends and caps at 250 events", () => {
    const current: IEventBuffer = {
      docId: "doc",
      events: Array.from({ length: 250 }, (_, index) => event(index)),
    };
    const next = mergeLiveEvents(current, "doc", [event(999)]);
    assert.equal(next.events.length, 250);
    assert.equal(next.events.at(-1)?.seq, 999);
  });

  it("detects a running run from persisted events", () => {
    assert.equal(isAgentRunning([]), false);
    assert.equal(
      isAgentRunning([
        { seq: 1, kind: "run", data: { status: "running" }, createdAt: 1 },
      ]),
      true,
    );
    assert.equal(
      isAgentRunning([
        { seq: 1, kind: "run", data: { status: "running" }, createdAt: 1 },
        { seq: 2, kind: "run", data: { status: "done" }, createdAt: 2 },
      ]),
      false,
    );
  });
});

describe("run start timestamps", () => {
  it("uses the latest run start timestamp", () => {
    assert.equal(latestRunStartedAt([]), 0);
    assert.equal(
      latestRunStartedAt([
        { seq: 1, kind: "run", data: {}, createdAt: 100 },
        { seq: 2, kind: "tool", data: {}, createdAt: 150 },
        { seq: 3, kind: "run", data: {}, createdAt: 200 },
      ]),
      200,
    );
  });

  it("only exposes events for the active document", () => {
    const current: IEventBuffer = { docId: "doc", events: [event(1)] };
    assert.deepEqual(eventsForDoc(current, "doc"), [event(1)]);
    assert.deepEqual(eventsForDoc(current, "other"), []);
    assert.equal(
      eventsForDoc(current, "other"),
      eventsForDoc(current, "other"),
    );
    assert.deepEqual(eventsForDoc({ events: [] }, undefined), []);
  });
});
