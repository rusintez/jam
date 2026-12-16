import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { loadSkillCatalog } from "agents/skills";
import {
  AIHERO_SKILLS,
  aiheroSkillSource,
  aiheroSkillId,
  toBuiltinLibrarySkills,
} from "../src/skills/aihero";

describe("AI Hero built-in skills", () => {
  it("bundles the 27 published skills with unique names", () => {
    assert.equal(AIHERO_SKILLS.length, 27);
    const names = new Set(AIHERO_SKILLS.map(skill => skill.name));
    assert.equal(names.size, 27);
    for (const skill of AIHERO_SKILLS) {
      assert.ok(skill.description.length > 0);
      assert.ok(skill.body.length > 0);
    }
  });

  it("exposes library entries and a loadable manifest catalog", async () => {
    const library = toBuiltinLibrarySkills("ws1");
    assert.equal(library.length, 27);
    assert.equal(library[0]!.builtIn, true);
    assert.equal(library[0]!.source, "AI Hero");
    assert.ok(library[0]!.id.startsWith("builtin:aihero:"));
    assert.equal(library[0]!.id, aiheroSkillId(AIHERO_SKILLS[0]!.name));
    const catalog = await loadSkillCatalog([aiheroSkillSource()]);
    assert.equal(catalog.skills.length, 27);
    const activated = catalog.activate("tdd");
    assert.equal(activated.ok, true);
    if (activated.ok) assert.match(activated.value, /tdd|test/i);
    assert.equal(catalog.diagnostics.length, 0);
  });
});
