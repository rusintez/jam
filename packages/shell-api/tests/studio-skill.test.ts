import assert from "node:assert/strict";
import { loadSkillCatalog } from "agents/skills";
import { it } from "vitest";
import { zSkill } from "../src/contracts";
import { sitesSkillSource } from "../src/skills/sites";
import {
  studioLibrarySkill,
  studioSkillSource,
  isStudioSkillName,
} from "../src/skills/studio";

it("exposes the same selectable Studio skill to Astra and Library alongside live hosting", async () => {
  const catalog = await loadSkillCatalog([
    sitesSkillSource(),
    studioSkillSource(),
  ]);
  assert.deepEqual(catalog.diagnostics, []);
  const skill = zSkill.parse(studioLibrarySkill("workspace"));
  assert.equal(skill.builtIn, true);
  assert.ok(isStudioSkillName(skill.name.toUpperCase()));
  assert.ok(!isStudioSkillName("custom-deck"));
  const activated = catalog.activate(skill.name);
  assert.ok(activated.ok);
  assert.ok(activated.value.includes(skill.instructions));
  assert.ok(catalog.activate("expose-sites").ok);
});
