import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { compactEventData, eventPayload } from "../src/events";

describe("event compaction", () => {
  it("clips tool output while preserving other fields", () => {
    const value = compactEventData("tool", {
      callId: "call-1",
      output: "x".repeat(2_000),
    }) as Record<string, unknown>;
    assert.equal(value.callId, "call-1");
    assert.equal((value.output as string).length, 1_200);
  });

  it("caps large tool inputs while keeping small ones structured", () => {
    const small = compactEventData("tool", { input: { x: 1 } }) as {
      input: unknown;
    };
    assert.deepEqual(small.input, { x: 1 });
    const large = compactEventData("tool", {
      input: { value: "x".repeat(3_000) },
    }) as { input: string };
    assert.equal(large.input.length, 2_001);
  });

  it("clips reasoning and subagent results", () => {
    assert.equal(
      (
        compactEventData("reasoning", { text: "x".repeat(3_000) }) as {
          text: string;
        }
      ).text.length,
      2_000,
    );
    assert.equal(
      (
        compactEventData("subagent", { result: "x".repeat(3_000) }) as {
          result: string;
        }
      ).result.length,
      1_200,
    );
  });

  it("clips delta text and thinking", () => {
    const value = compactEventData("delta", {
      text: "x".repeat(5_000),
      thinking: "y".repeat(3_000),
    }) as { text: string; thinking: string };
    assert.equal(value.text.length, 4_000);
    assert.equal(value.thinking.length, 2_000);
  });
});

describe("live event compaction", () => {
  it("leaves live delta text intact", () => {
    const value = compactEventData(
      "delta",
      { text: "x".repeat(5_000) },
      "live",
    ) as { text: string };
    assert.equal(value.text.length, 5_000);
  });

  it("preserves non-object and unrelated event data", () => {
    assert.equal(compactEventData("tool", "plain"), "plain");
    const data = { status: "done" };
    assert.equal(compactEventData("run", data), data);
  });
});

describe("event payload", () => {
  it("stores valid JSON even for oversized events", () => {
    const raw = eventPayload("tool", {
      callId: "call-1",
      output: "x".repeat(30_000),
      input: { value: "y".repeat(30_000) },
    });
    const parsed = JSON.parse(raw) as { callId?: string; truncated?: string };
    assert.ok(
      parsed.callId === "call-1" || typeof parsed.truncated === "string",
    );
    assert.ok(raw.length <= 20_000);
  });
});
