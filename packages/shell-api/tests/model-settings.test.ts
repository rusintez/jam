import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  zThreadModelInput,
  zThreadSummary,
  zWorkspaceModelInput,
} from "../src/contracts";
import {
  DEFAULT_MODEL_ID,
  DEFAULT_THINKING_LEVEL,
  normalizeThinkingLevel,
  parseModelId,
  parseThinkingLevel,
  thinkingLevelsFor,
} from "../src/model-settings";

describe("model settings validation", () => {
  it("parses known models and thinking levels", () => {
    assert.equal(parseModelId("deepseek-flash"), "deepseek-flash");
    assert.equal(parseModelId("deepseek-v4-pro"), "deepseek-v4-pro");
    assert.equal(parseModelId("other"), null);
    assert.equal(parseThinkingLevel("low"), "low");
    assert.equal(parseThinkingLevel("max"), "max");
    assert.equal(parseThinkingLevel("ultra"), null);
  });

  it("normalizes thinking levels to model capabilities", () => {
    assert.deepEqual(thinkingLevelsFor("deepseek-flash"), [
      "low",
      "high",
      "max",
    ]);
    assert.deepEqual(thinkingLevelsFor("deepseek-v4-pro"), ["high", "max"]);
    assert.equal(normalizeThinkingLevel("deepseek-v4-pro", "low"), "high");
    assert.equal(normalizeThinkingLevel("deepseek-flash", "low"), "low");
    assert.equal(normalizeThinkingLevel("deepseek-v4-pro", undefined), "high");
    assert.equal(DEFAULT_MODEL_ID, "deepseek-flash");
    assert.equal(DEFAULT_THINKING_LEVEL, "low");
  });

  it("validates model contracts", () => {
    assert.equal(
      zThreadModelInput.safeParse({
        modelId: "deepseek-v4-pro",
        thinkingLevel: "high",
      }).success,
      true,
    );
    assert.equal(
      zThreadModelInput.safeParse({
        modelId: "deepseek-v5",
        thinkingLevel: "high",
      }).success,
      false,
    );
    assert.equal(
      zWorkspaceModelInput.safeParse({
        modelId: "deepseek-flash",
        thinkingLevel: "max",
      }).success,
      true,
    );
  });
});

describe("thread model summary contract", () => {
  it("accepts persisted model overrides", () => {
    assert.equal(
      zThreadSummary.safeParse({
        id: "t1",
        workspaceId: "w1",
        projectId: null,
        kind: "thread",
        title: "Thread",
        readOnly: false,
        createdBy: "u1",
        lastMessageAt: null,
        lastSummary: null,
        lastAuthorName: null,
        collaborators: [],
        createdAt: 1,
        modelId: "deepseek-flash",
        thinkingLevel: "low",
      }).success,
      true,
    );
  });
});
