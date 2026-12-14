import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { groupAgentTurns, mergeAgentEvents } from "../src/board/agent-turns";

const messages = [
  { id: "u1", role: "user" as const, createdAt: 100 },
  { id: "a1", role: "assistant" as const, createdAt: 300 },
  { id: "u2", role: "user" as const, createdAt: 500 },
  { id: "a2", role: "assistant" as const, createdAt: 700 },
];
const events = [
  { seq: 1, kind: "tool", data: {}, createdAt: 120 },
  { seq: 2, kind: "subagent", data: {}, createdAt: 220 },
  { seq: 3, kind: "tool", data: {}, createdAt: 620 },
];

describe("agent turns", () => {
  it("groups messages and events into turns", () => {
    const turns = groupAgentTurns(messages, events);
    assert.equal(turns.length, 2);
    assert.equal(turns[0]?.assistant?.id, "a1");
    assert.deepEqual(
      turns[0]?.events.map(event => event.seq),
      [1, 2],
    );
    assert.deepEqual(
      turns[1]?.events.map(event => event.seq),
      [3],
    );
  });

  it("merges live and historical events by seq", () => {
    const merged = mergeAgentEvents([events[0]!], [events[0]!, events[1]!]);
    assert.deepEqual(
      merged.map(event => event.seq),
      [1, 2],
    );
  });

  it("keeps an assistant-only turn and attaches early events", () => {
    const turns = groupAgentTurns(
      [{ id: "a", role: "assistant" as const, createdAt: 100 }],
      [{ seq: 1, kind: "tool", data: {}, createdAt: 50 }],
    );
    assert.equal(turns.length, 1);
    assert.equal(turns[0]?.assistant?.id, "a");
    assert.deepEqual(
      turns[0]?.events.map(event => event.seq),
      [1],
    );
  });

  it("attaches events after the last user turn to that turn", () => {
    const turns = groupAgentTurns(messages, [
      ...events,
      { seq: 4, kind: "tool", data: {}, createdAt: 900 },
    ]);
    assert.deepEqual(
      turns[1]?.events.map(event => event.seq),
      [3, 4],
    );
  });
});

describe("agent turn event placement edges", () => {
  it("falls back to the first turn and ignores empty turns", () => {
    const turns = groupAgentTurns(
      [
        { id: "a", role: "assistant", createdAt: 10 },
        { id: "b", role: "user", createdAt: 30 },
      ],
      [
        { seq: 1, kind: "x", data: null, createdAt: 1 },
        { seq: 2, kind: "y", data: null, createdAt: 40 },
      ],
    );
    assert.deepEqual(
      turns[0]?.events.map(event => event.seq),
      [1],
    );
    assert.deepEqual(
      turns[1]?.events.map(event => event.seq),
      [2],
    );
    assert.deepEqual(groupAgentTurns([], []), []);
  });
});

describe("agent turn event fallback", () => {
  it("assigns an early event to the first user turn when every turn starts later", () => {
    const turns = groupAgentTurns(
      [{ id: "u", role: "user", createdAt: 100 }],
      [{ seq: 1, kind: "early", data: null, createdAt: 1 }],
    );
    assert.deepEqual(
      turns[0]?.events.map(event => event.seq),
      [1],
    );
  });
});
