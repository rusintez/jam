import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { it } from "vitest";
import { app } from "../src/app";
import { hashToken } from "../src/auth/session";
import type { IOnboarding } from "../src/contracts/onboarding";

const DAY = 24 * 60 * 60 * 1000;
type IBody = IOnboarding & { error?: string; current?: IOnboarding };

const json = async (response: Response) => (await response.json()) as IBody;

const createDb = (now: number, sessions: Record<string, string>) => {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_init", "0019_onboarding"]) {
    db.exec(
      readFileSync(
        new URL(`../migrations/${file}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  db.exec(
    "CREATE TABLE IF NOT EXISTS artifacts (id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS sites (id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS project_style_guides (project_id TEXT PRIMARY KEY);",
  );
  db.exec(
    readFileSync(
      new URL("../migrations/0022_archive.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const user of ["owner", "guest"]) {
    db.prepare("INSERT INTO users(id,email,created_at) VALUES (?,?,0)").run(
      user,
      `${user}@example.com`,
    );
    db.prepare("INSERT INTO sessions VALUES (?,?,?,0)").run(
      sessions[user]!,
      user,
      Date.now() + 60_000,
    );
  }
  db.exec(`
    INSERT INTO accounts(id,principal_user_id,name,created_at)
      VALUES ('a','owner','A',0);
    INSERT INTO workspaces VALUES ('w','a','Old','old',0);
    INSERT INTO workspaces VALUES ('n','a','New','new',${now});
    INSERT INTO workspaces VALUES ('x','a','Other','other',0);
    INSERT INTO threads(id,workspace_id,title,created_by,created_at)
      VALUES ('t','w','T','owner',0);
    INSERT INTO thread_members(thread_id,user_id,created_at)
      VALUES ('t','guest',0);
  `);
  return db;
};

const fixture = async () => {
  const now = Date.now();
  const tokens = {
    owner: await hashToken("owner"),
    guest: await hashToken("guest"),
  };
  const db = createDb(now, tokens);
  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: SQLInputValue[]) => ({
        first: () => db.prepare(sql).get(...args) ?? null,
        all: () => ({ results: db.prepare(sql).all(...args) }),
        run: () => ({ meta: db.prepare(sql).run(...args) }),
      }),
    }),
  };
  const request = (user: string, data?: unknown, id = "w", assist = false) =>
    app.request(
      `/api/shell/workspaces/${id}/onboarding${assist ? "/assist" : ""}`,
      {
        headers: {
          cookie: `shell_session=${user}`,
          "content-type": "application/json",
        },
        method: assist ? "POST" : data === undefined ? "GET" : "PATCH",
        body: data === undefined ? undefined : JSON.stringify(data),
      },
      { DB } as never,
    );
  return { db, request };
};

const defaults = {
  revision: 0,
  flowVersion: 1,
  step: "welcome",
  status: "not_started",
  skipped: [],
  draft: {},
  profile: {},
  autoStart: false,
};

it("returns defaults and auto-starts only new principal workspaces", async () => {
  const { db, request } = await fixture();
  try {
    assert.equal((await request("unknown")).status, 401);
    const owner = await request("owner");
    assert.equal(owner.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await json(owner), defaults);
    assert.deepEqual(await json(await request("owner", undefined, "n")), {
      ...defaults,
      autoStart: true,
    });
    assert.deepEqual(await json(await request("guest")), defaults);
  } finally {
    db.close();
  }
});

it("isolates profiles by session and workspace and checks current access", async () => {
  const { db, request } = await fixture();
  try {
    const input = {
      revision: 0,
      step: "interview",
      status: "in_progress",
      draft: { profile: { goal: "Private project" } },
      skipped: ["audience"],
    };
    const saved = await request("guest", input);
    assert.equal(saved.status, 200);
    assert.equal((await json(saved)).revision, 1);
    const guest = await json(await request("guest"));
    assert.deepEqual(guest.draft, input.draft);
    assert.deepEqual(await json(await request("owner")), defaults);
    db.exec("DELETE FROM thread_members");
    assert.equal((await request("guest")).status, 403);
    assert.equal((await request("guest", input)).status, 403);
  } finally {
    db.close();
  }
});

it("validates updates and rejects member-only steps", async () => {
  const { db, request } = await fixture();
  try {
    assert.equal(
      (await request("guest", { revision: 0, profile: { goal: "x" } })).status,
      200,
    );
    assert.equal(
      (await request("guest", { revision: 0, profile: { goal: "x" } })).status,
      409,
    );
    assert.equal(
      (
        await request("guest", {
          revision: 0,
          profile: { goal: "a".repeat(501) },
        })
      ).status,
      400,
    );
    assert.equal(
      (await request("guest", { revision: 1, step: "style" })).status,
      403,
    );
    assert.equal(
      (await request("guest", { revision: 1, step: "invite" })).status,
      403,
    );
    assert.equal(
      (await request("guest", { revision: 1, unknown: true })).status,
      400,
    );
  } finally {
    db.close();
  }
});

it("saves drafts with guide data and marks setup complete", async () => {
  const { db, request } = await fixture();
  try {
    await request("guest", { revision: 0, profile: { goal: "Review" } });
    const saved = await request("guest", {
      revision: 1,
      step: "preferences",
      status: "in_progress",
      profile: { goal: "Review" },
      draft: { styleGuide: { name: "DESIGN.md", content: "# Guide" } },
      skipped: ["invite"],
    });
    assert.equal(saved.status, 200);
    assert.equal((await json(saved)).revision, 2);
    const complete = await request("guest", {
      revision: 2,
      status: "completed",
      step: "finish",
      profile: { goal: "Review" },
      draft: {},
    });
    assert.equal((await json(complete)).status, "completed");
  } finally {
    db.close();
  }
});

it("returns the newer record on stale writes", async () => {
  const { db, request } = await fixture();
  try {
    await request("guest", { revision: 0, profile: { goal: "First" } });
    await request("guest", {
      revision: 1,
      profile: { goal: "Second" },
      step: "preferences",
    });
    const stale = await request("guest", {
      revision: 1,
      profile: { goal: "Stale" },
    });
    assert.equal(stale.status, 409);
    const body = await json(stale);
    assert.equal(body.current?.revision, 2);
    assert.deepEqual(body.current?.profile, { goal: "Second" });
    assert.equal(body.current?.step, "preferences");
  } finally {
    db.close();
  }
});

it("expires abandoned drafts after 30 days without dropping confirmed profiles", async () => {
  const { db, request } = await fixture();
  try {
    const old = Date.now() - 31 * DAY;
    db.prepare(
      `INSERT INTO onboarding_profiles
       (workspace_id,user_id,flow_version,step,status,skipped_json,draft_json,profile_json,revision,created_at,updated_at)
       VALUES ('w','owner',1,'interview','in_progress','["audience"]',?,?,4,?,?)`,
    ).run(
      JSON.stringify({ profile: { goal: "Draft goal" } }),
      JSON.stringify({ goal: "Confirmed" }),
      old,
      old,
    );
    const expired = await json(await request("owner"));
    assert.equal(expired.status, "dismissed");
    assert.equal(expired.step, "welcome");
    assert.deepEqual(expired.draft, {});
    assert.deepEqual(expired.skipped, []);
    assert.deepEqual(expired.profile, { goal: "Confirmed" });
    assert.equal(expired.revision, 5);
    db.prepare(
      `INSERT INTO onboarding_profiles
       (workspace_id,user_id,flow_version,step,status,draft_json,profile_json,revision,created_at,updated_at)
       VALUES ('n','owner',1,'finish','completed','{}','{}',1,?,?)`,
    ).run(old, old);
    assert.equal(
      (await json(await request("owner", undefined, "n"))).status,
      "completed",
    );
  } finally {
    db.close();
  }
});

it("restricts writing help to current participants without saving private text", async () => {
  const { db, request } = await fixture();
  const input = {
    mode: "write",
    profile: {},
    field: "goal",
    text: "weekly reporting",
  };
  try {
    assert.equal((await request("unknown", input, "w", true)).status, 401);
    assert.equal((await request("guest", input, "x", true)).status, 403);
    assert.equal(
      (await request("guest", { ...input, tools: ["publish"] }, "w", true))
        .status,
      400,
    );
    const result = await request("guest", input, "w", true);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await result.json(), { suggestion: null });
    assert.deepEqual(await json(await request("guest")), defaults);
  } finally {
    db.close();
  }
});
