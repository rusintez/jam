import assert from "node:assert/strict";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { it } from "vitest";
import {
  loadOwnProfile,
  renderPrivateProfilePrompt,
} from "../src/onboarding/profile-prompt";

it("renders private CoS profile guidance without leaking into shared contexts", () => {
  assert.equal(renderPrivateProfilePrompt(null), undefined);
  assert.equal(renderPrivateProfilePrompt({}), undefined);
  assert.equal(renderPrivateProfilePrompt({ goal: "  " }), undefined);
  const prompt = renderPrivateProfilePrompt(
    {
      goal: "Friday founder update",
      audience: "Founders",
      responsibility: "Runs operations",
      preference: "Lead with decisions",
    },
    "Maya",
  );
  assert.ok(prompt);
  assert.match(prompt!, /Private principal profile for Maya/);
  assert.match(prompt!, /Friday founder update/);
  assert.match(prompt!, /Founders/);
  assert.match(prompt!, /Runs operations/);
  assert.match(prompt!, /Lead with decisions/);
  assert.match(prompt!, /private Chief of Staff thread/);
  assert.match(prompt!, /Never reveal/);
});

it("loads only the owner profile and handles malformed or missing rows", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE onboarding_profiles (
      workspace_id TEXT, user_id TEXT, profile_json TEXT
    );
  `);
  db.prepare("INSERT INTO onboarding_profiles VALUES ('w','u1',?)").run(
    JSON.stringify({ goal: "Ship launch" }),
  );
  db.prepare(
    "INSERT INTO onboarding_profiles VALUES ('w','u2','not json')",
  ).run();
  db.prepare("INSERT INTO onboarding_profiles VALUES ('w','u3',?)").run(
    JSON.stringify({ goal: "x".repeat(501) }),
  );
  const prepare = (sql: string) => ({
    bind: (...args: SQLInputValue[]) => ({
      first: () => db.prepare(sql).get(...args) ?? null,
      run: () => ({ meta: db.prepare(sql).run(...args) }),
    }),
  });
  const env = { DB: { prepare } } as never;
  try {
    assert.deepEqual(await loadOwnProfile(env, "w", "u1"), {
      goal: "Ship launch",
    });
    assert.equal(await loadOwnProfile(env, "w", "missing"), null);
    assert.equal(await loadOwnProfile(env, "w", "u2"), null);
    assert.equal(await loadOwnProfile(env, "w", "u3"), null);
  } finally {
    db.close();
  }
});
