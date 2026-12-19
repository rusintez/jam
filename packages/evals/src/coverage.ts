import type { IEvalScenario } from "./types";

export const AUXILIARY_TOOLS: Readonly<Record<string, string>> = {
  read_skill_resource:
    "Provided by agents/skills for bundled skill resources; current BOARD_SKILLS carry no resources.",
};

export type IEvalCoverage = {
  tools: readonly string[];
  skills: readonly string[];
};

export const coverageGaps = (
  catalog: IEvalCoverage,
  scenarios: readonly IEvalScenario[],
) => {
  const coveredTools = new Set(
    scenarios.flatMap(scenario => scenario.expect.tools ?? []),
  );
  if (scenarios.some(scenario => scenario.expect.skill)) {
    coveredTools.add("activate_skill");
  }
  const coveredSkills = new Set(
    scenarios.flatMap(scenario => scenario.expect.skill ?? []),
  );
  const ids = scenarios.map(scenario => scenario.id);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  return {
    missingTools: catalog.tools.filter(
      name => !coveredTools.has(name) && !(name in AUXILIARY_TOOLS),
    ),
    missingSkills: catalog.skills.filter(name => !coveredSkills.has(name)),
    duplicateIds,
  };
};
