import { SKILL_SCENARIOS } from "./skills";
import { TOOL_SCENARIOS } from "./tools";
import { WORKFLOW_SCENARIOS } from "./workflows";
import type { IEvalScenario } from "../src/types";

export const SCENARIOS: readonly IEvalScenario[] = [
  ...TOOL_SCENARIOS,
  ...SKILL_SCENARIOS,
  ...WORKFLOW_SCENARIOS,
];

export const SCENARIOS_BY_ID = new Map(
  SCENARIOS.map(scenario => [scenario.id, scenario]),
);
