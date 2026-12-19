import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createEvalModels, resolveModelConfig } from "../src/model";
import { runScenario } from "../src/runner";
import { assertExpectations } from "../src/vitest-helpers";
import type { IEvalScenario } from "../src/types";

const liveScenario: IEvalScenario = {
  id: "live-generate-image",
  title: "Generate a real image through the agent tool",
  category: "workflow",
  prompt:
    "Generate a simple flat yellow banana icon on a plain white background and add it to the board at (100, 100).",
  maxTurns: 4,
  expect: {
    tools: ["generate_image"],
    imageActions: [{ type: "add_image" }],
    noToolErrors: true,
  },
};

describe.skipIf(process.env.EVAL_LIVE_IMAGE !== "1")(
  "live generate_image",
  () => {
    it("calls generate_image and stores a real image asset", async () => {
      const config = resolveModelConfig();
      const models = createEvalModels(config);
      const { trace } = await runScenario(liveScenario, {
        config,
        models,
        liveImage: true,
      });
      assertExpectations(liveScenario, trace);
      const asset = trace.storedAssets[0];
      assert.ok(asset, "expected a generated image to be stored");
      assert.ok(
        asset.bytes > 1_000,
        `expected image bytes, got ${asset.bytes}`,
      );
      assert.match(asset.signature, /^(89504e47|ffd8ff)/);
      const action = trace.imageActions[0];
      assert.equal(action?.type, "add_image");
      if (action?.type === "add_image") {
        assert.match(action.src, /^\/api\/assets\/eval-doc\//);
      }
    }, 120_000);
  },
);
