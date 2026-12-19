import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createModels } from "@earendil-works/pi-ai/models";
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from "@earendil-works/pi-ai";
import { runEvalScenario } from "../src/vitest-helpers";

const searchScenario = {
  id: "runner-smoke",
  title: "Scripted search",
  category: "tool" as const,
  prompt: "Find a mountain sunrise image.",
  expect: {
    tools: ["search_images"],
    toolArgs: {
      search_images: (args: Record<string, unknown>) =>
        args.query === "mountain sunrise",
    },
  },
};

describe("eval runner", () => {
  it("runs a scripted model through the real tools and captures the trace", async () => {
    const faux = fauxProvider();
    const models = createModels();
    models.setProvider(faux.provider);
    faux.setResponses([
      fauxAssistantMessage(
        fauxToolCall("search_images", { query: "mountain sunrise" }),
        { stopReason: "toolUse" },
      ),
      fauxAssistantMessage("I found a mountain sunrise image."),
    ]);
    const { trace } = await runEvalScenario(
      searchScenario,
      { provider: "faux", modelId: faux.getModel().id, thinkingLevel: "low" },
      models,
    );
    assert.equal(trace.status, "done");
    assert.equal(trace.toolCalls[0]?.name, "search_images");
    assert.match(trace.toolCalls[0]?.result ?? "", /Mountain sunrise/);
    assert.match(trace.finalText, /mountain sunrise image/);
  });

  it("fails with the trace when the scripted model skips the expected tool", async () => {
    const faux = fauxProvider();
    const models = createModels();
    models.setProvider(faux.provider);
    faux.setResponses([fauxAssistantMessage("No tools needed.")]);
    await assert.rejects(
      () =>
        runEvalScenario(
          {
            id: "runner-miss",
            title: "Expects a tool",
            category: "tool",
            prompt: "Find an image.",
            expect: { tools: ["search_images"] },
          },
          {
            provider: "faux",
            modelId: faux.getModel().id,
            thinkingLevel: "low",
          },
          models,
        ),
      /expected tool "search_images" to be called/,
    );
  });
});
