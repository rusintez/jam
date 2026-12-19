import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { EntryRecord } from "@earendil-works/pi-durable";
import { zThreadRun, zThreadEvent } from "../src/contracts";
import { usageFrom } from "../src/thread/pi-parts";

const usage = {
  input: 1200,
  output: 80,
  cacheRead: 300,
  cacheWrite: 50,
  reasoning: 20,
  totalTokens: 1630,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.0125 },
};

const assistantEntry = (id: number, model: string, messageUsage: unknown) =>
  ({
    id,
    model: [
      {
        role: "assistant",
        model,
        content: [{ type: "text", text: "ok" }],
        usage: messageUsage,
      },
    ],
  }) as unknown as EntryRecord;

describe("token usage extraction", () => {
  it("uses the latest assistant usage and maps it to contract fields", () => {
    const entries = [
      assistantEntry(1, "deepseek-flash", { ...usage, totalTokens: 900 }),
      assistantEntry(2, "deepseek-flash", usage),
    ];
    assert.deepEqual(
      usageFrom(entries, undefined, {
        id: "deepseek-flash",
        contextWindow: 1_000_000,
      }),
      {
        inputTokens: 1200,
        outputTokens: 80,
        cacheReadTokens: 300,
        cacheWriteTokens: 50,
        reasoningTokens: 20,
        totalTokens: 1630,
        costUsd: 0.0125,
        modelId: "deepseek-flash",
        contextWindow: 1_000_000,
      },
    );
  });

  it("returns undefined when no assistant usage exists", () => {
    assert.equal(usageFrom([], undefined), undefined);
    assert.equal(
      usageFrom(
        [assistantEntry(1, "deepseek-flash", { ...usage, totalTokens: 0 })],
        undefined,
      ),
      undefined,
    );
  });
});

describe("usage contracts", () => {
  it("accepts runs and terminal events with optional usage", () => {
    const run = {
      id: "r1",
      threadId: "t1",
      status: "completed",
      startedAt: 1,
      finishedAt: 2,
      error: null,
      parts: [],
      usage: {
        inputTokens: 10,
        outputTokens: 2,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        totalTokens: 12,
        contextWindow: 1_000_000,
      },
    };
    assert.equal(zThreadRun.safeParse(run).success, true);
    assert.equal(
      zThreadRun.safeParse({
        ...run,
        usage: { ...run.usage, totalTokens: -1 },
      }).success,
      false,
    );
    assert.equal(
      zThreadEvent.safeParse({
        seq: 1,
        type: "run.completed",
        runId: "r1",
        finishedAt: 2,
        usage: run.usage,
      }).success,
      true,
    );
  });
});
