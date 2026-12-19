import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { coverageGaps } from "../src/coverage";
import { evalCatalogNames } from "../src/toolset";
import { SCENARIOS } from "../scenarios";

describe("eval catalog coverage", () => {
  it("covers every registered tool and skill with a scenario", async () => {
    const catalog = await evalCatalogNames();
    const gaps = coverageGaps(catalog, SCENARIOS);
    assert.deepEqual(gaps, {
      missingTools: [],
      missingSkills: [],
      duplicateIds: [],
    });
  });

  it("includes workflow scenarios", () => {
    const workflows = SCENARIOS.filter(
      scenario => scenario.category === "workflow",
    );
    assert.ok(workflows.length >= 3);
  });
});
