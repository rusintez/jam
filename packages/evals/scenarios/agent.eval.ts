import { describe, it } from "vitest";
import { createEvalModels, resolveModelConfig } from "../src/model";
import { runEvalScenario } from "../src/vitest-helpers";
import { SCENARIOS } from "./index";

const config = resolveModelConfig();
const models = createEvalModels(config);

describe(`agent evals (${config.provider}/${config.modelId})`, () => {
  for (const scenario of SCENARIOS) {
    it(`${scenario.category}/${scenario.id} — ${scenario.title}`, async () => {
      const { durationMs } = await runEvalScenario(scenario, config, models);
      console.log(`ok ${scenario.category}/${scenario.id} (${durationMs}ms)`);
    });
  }
});
