import assert from "node:assert/strict";
import { evaluateExpectations, formatTrace } from "./checks";
import { runScenario } from "./runner";
import type { Models } from "@earendil-works/pi-ai";
import type { IEvalModelConfig } from "./model";
import type { IEvalScenario, IEvalTrace } from "./types";

export const assertExpectations = (
  scenario: IEvalScenario,
  trace: IEvalTrace,
) => {
  const failures = evaluateExpectations(scenario.expect, trace);
  assert.equal(
    failures.length,
    0,
    `${scenario.id} failed:\n${failures.map(failure => `- ${failure}`).join("\n")}\n\n${formatTrace(trace)}`,
  );
};

export const runEvalScenario = async (
  scenario: IEvalScenario,
  config: IEvalModelConfig,
  models?: Models,
) => {
  const { trace, durationMs } = await runScenario(scenario, { config, models });
  assertExpectations(scenario, trace);
  return { trace, durationMs };
};
