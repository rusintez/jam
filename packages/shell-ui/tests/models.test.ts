import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  DEFAULT_MODEL_ID,
  DEFAULT_THINKING_LEVEL,
  effectiveModelSettings,
  isModelId,
  isThinkingLevel,
  MODEL_OPTIONS,
  modelLabelOf,
  modelOptionOf,
  normalizeThinkingLevel,
  THINKING_OPTIONS,
  thinkingLabelOf,
  thinkingLevelsFor,
} from "../src/shell/engine/models";

describe("model selector helpers", () => {
  it("normalizes thinking levels per model", () => {
    assert.deepEqual(thinkingLevelsFor("deepseek-flash"), [
      "low",
      "high",
      "max",
    ]);
    assert.deepEqual(thinkingLevelsFor("deepseek-v4-pro"), ["high", "max"]);
    assert.equal(normalizeThinkingLevel("deepseek-v4-pro", "low"), "high");
    assert.equal(normalizeThinkingLevel("deepseek-flash", "max"), "max");
  });

  it("resolves thread overrides over workspace defaults over fallbacks", () => {
    assert.deepEqual(
      effectiveModelSettings(
        { modelId: "deepseek-v4-pro", thinkingLevel: "low" },
        { defaultModelId: "deepseek-flash", defaultThinkingLevel: "max" },
      ),
      { modelId: "deepseek-v4-pro", thinkingLevel: "high" },
    );
    assert.deepEqual(
      effectiveModelSettings(null, {
        defaultModelId: "deepseek-v4-pro",
        defaultThinkingLevel: "high",
      }),
      { modelId: "deepseek-v4-pro", thinkingLevel: "high" },
    );
    assert.deepEqual(effectiveModelSettings(null, null), {
      modelId: DEFAULT_MODEL_ID,
      thinkingLevel: DEFAULT_THINKING_LEVEL,
    });
    assert.deepEqual(effectiveModelSettings(null, {}), {
      modelId: DEFAULT_MODEL_ID,
      thinkingLevel: DEFAULT_THINKING_LEVEL,
    });
  });

  it("exposes labels and type guards for UI controls", () => {
    assert.equal(modelOptionOf("deepseek-flash").shortLabel, "Flash");
    assert.equal(modelOptionOf("deepseek-v4-pro").shortLabel, "Pro");
    assert.equal(thinkingLabelOf("high"), "High");
    assert.equal(isModelId("deepseek-v4-pro"), true);
    assert.equal(isModelId("other"), false);
    assert.equal(isModelId(null), false);
    assert.equal(isThinkingLevel("max"), true);
    assert.equal(isThinkingLevel(undefined), false);
    assert.equal(MODEL_OPTIONS.length, 2);
    assert.equal(THINKING_OPTIONS.length, 3);
  });
});

describe("model label helper", () => {
  it("labels known models and falls back to raw model ids", () => {
    assert.equal(modelLabelOf("deepseek-v4-pro"), "DeepSeek V4 Pro");
    assert.equal(modelLabelOf("custom-model"), "custom-model");
  });
});
