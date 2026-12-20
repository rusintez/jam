import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { it } from "vitest";
import { app } from "../src/app";
import { hashToken } from "../src/auth/session";
import type {
  IWorkspaceSetup,
  ISetupPreferencesPatch,
} from "../src/contracts/setup";

type IBody = IWorkspaceSetup & { error?: string };

const json = async (response: Response) => (await response.json()) as IBody;

const createDb = async () => {
  const db = new DatabaseSync(":memory:");
  for (const file of [
    "0001_init",
    "0009_project_style_guides",
    "0011_invite_links",
    "0019_onboarding",
    "0021_workspace_setup",
  ]) {
    db.exec(
      readFileSync(
        new URL(`../migrations/${file}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  for (const user of ["owner", "guest", "other"]) {
    db.prepare("INSERT INTO users(id,email,created_at) VALUES (?,?,0)").run(
      user,
      `${user}@example.com`,
    );
    db.prepare("INSERT INTO sessions VALUES (?,?,?,0)").run(
      await hashToken(user),
      user,
      Date.now() + 60_000,
    );
  }
  db.exec(`
    INSERT INTO accounts(id,principal_user_id,name,created_at)
      VALUES ('a','owner','A',0), ('b','other','B',0);
    INSERT INTO workspaces(id,account_id,name,slug,created_at)
      VALUES ('w','a','W','w',0), ('y','a','Y','y',0), ('x','b','X','x',0);
    INSERT INTO threads(id,workspace_id,kind,title,created_by,created_at)
      VALUES ('cos','w','cos','Chief of Staff','owner',0);
    INSERT INTO thread_members(thread_id,user_id,created_at)
      VALUES ('cos','guest',0);
  `);
  return db;
};

const fixture = async () => {
  const db = await createDb();
  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: SQLInputValue[]) => ({
        first: () => db.prepare(sql).get(...args) ?? null,
        all: () => ({ results: db.prepare(sql).all(...args) }),
        run: () => ({ meta: db.prepare(sql).run(...args) }),
      }),
    }),
  };
  const request = (
    user: string,
    method: string,
    workspaceId = "w",
    body?: unknown,
  ) =>
    app.request(
      `/api/shell/workspaces/${workspaceId}/setup`,
      {
        method,
        headers: {
          cookie: `shell_session=${user}`,
          "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      { DB } as never,
    );
  const get = async (user = "owner", workspaceId = "w") =>
    json(await request(user, "GET", workspaceId));
  const patch = async (
    body: ISetupPreferencesPatch,
    user = "owner",
    workspaceId = "w",
  ) => json(await request(user, "PATCH", workspaceId, body));
  return { db, request, get, patch };
};

const statusOf = (summary: IWorkspaceSetup, id: string) =>
  summary.actions.find(action => action.id === id)?.status;

it("returns an empty owner checklist and rejects members or strangers", async () => {
  const { db, request, get } = await fixture();
  try {
    assert.equal((await request("unknown", "GET")).status, 401);
    assert.equal((await request("guest", "GET")).status, 403);
    assert.equal((await request("other", "GET")).status, 403);
    const response = await request("owner", "GET");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const summary = await json(response);
    assert.equal(summary.revision, 0);
    assert.equal(summary.hidden, false);
    assert.equal(summary.collapsed, false);
    assert.equal(summary.completed, 0);
    assert.equal(summary.total, 4);
    assert.deepEqual(
      summary.actions.map(action => action.status),
      ["open", "open", "open", "open"],
    );
    assert.equal(
      summary.actions.find(action => action.id === "thread")?.threadId,
      null,
    );
    assert.equal((await get()).completed, 0);
  } finally {
    db.close();
  }
});

it("derives pre-existing work and ignores project-only guides and cos threads", async () => {
  const { db, get } = await fixture();
  try {
    db.exec(`
      INSERT INTO projects(id,workspace_id,name,created_at)
        VALUES ('p1','w','Launch',10), ('p2','w','Ops',20);
      INSERT INTO threads(id,workspace_id,project_id,kind,title,created_by,last_message_at,created_at)
        VALUES ('t1','w','p1','thread','Launch','owner',30,10);
      INSERT INTO project_style_guides
        (project_id,workspace_id,name,content,updated_by,created_at,updated_at)
        VALUES ('p1','w','DESIGN.md','# Project','owner',0,0);
    `);
    const summary = await get();
    assert.equal(statusOf(summary, "thread"), "completed");
    assert.equal(statusOf(summary, "project"), "completed");
    assert.equal(statusOf(summary, "brand"), "open");
    assert.equal(statusOf(summary, "invite"), "open");
    assert.equal(
      summary.actions.find(action => action.id === "thread")?.threadId,
      "t1",
    );
    assert.equal(
      summary.actions.find(action => action.id === "project")?.projectId,
      "p1",
    );
    assert.equal(summary.completed, 2);
    assert.equal(summary.total, 4);
  } finally {
    db.close();
  }
});

it("counts active invitations, surfaces link-only readiness, and reopens expired or revoked rows", async () => {
  const { db, get } = await fixture();
  try {
    db.exec(`
      INSERT INTO threads(id,workspace_id,kind,title,created_by,created_at)
        VALUES ('t1','w','thread','Shared','owner',10);
      INSERT INTO invites(id,account_id,workspace_id,thread_id,email,role,token_hash,invited_by,expires_at,accepted_at,kind)
        VALUES ('i1','a','w','t1','','member','hash','owner',${Date.now() + 60_000},NULL,'link');
    `);
    let summary = await get();
    const invite = summary.actions.find(action => action.id === "invite");
    assert.equal(invite?.status, "completed");
    assert.equal(invite?.threadId, "t1");
    assert.equal(invite?.linkReady, true);
    db.prepare("UPDATE invites SET expires_at = ?").run(Date.now() - 1);
    summary = await get();
    assert.equal(statusOf(summary, "invite"), "open");
    db.prepare(
      `INSERT INTO invites(id,account_id,workspace_id,thread_id,email,role,token_hash,invited_by,expires_at,accepted_at,kind)
       VALUES ('i2','a','w','t1','friend@example.com','member','h2','owner',${Date.now() + 60_000},NULL,'email')`,
    ).run();
    summary = await get();
    assert.equal(statusOf(summary, "invite"), "completed");
    assert.equal(
      summary.actions.find(action => action.id === "invite")?.linkReady,
      false,
    );
    db.exec("DELETE FROM invites");
    db.exec(
      "INSERT INTO thread_members(thread_id,user_id,created_at) VALUES ('t1','guest',50)",
    );
    summary = await get();
    assert.equal(statusOf(summary, "invite"), "completed");
    assert.equal(
      summary.actions.find(action => action.id === "invite")?.linkReady,
      false,
    );
  } finally {
    db.close();
  }
});

it("skips, restores, and lets a real success supersede a skip", async () => {
  const { db, patch, get } = await fixture();
  try {
    const skipped = await patch({ revision: 0, skip: "invite" });
    assert.equal(skipped.revision, 1);
    assert.equal(statusOf(skipped, "invite"), "skipped");
    assert.equal(skipped.completed, 0);
    assert.equal(skipped.total, 3);
    const duplicate = await patch({ revision: 1, skip: "invite" });
    assert.deepEqual(duplicate.skipped, ["invite"]);
    assert.equal(duplicate.revision, 2);
    const restored = await patch({ revision: 2, restore: "invite" });
    assert.deepEqual(restored.skipped, []);
    assert.equal(restored.total, 4);
    await patch({ revision: restored.revision, skip: "project" });
    db.exec(
      "INSERT INTO projects(id,workspace_id,name,created_at) VALUES ('p1','w','Launch',10)",
    );
    const completed = await get();
    assert.equal(statusOf(completed, "project"), "completed");
    assert.deepEqual(completed.skipped, []);
    assert.equal(completed.total, 4);
    assert.equal(completed.completed, 1);
  } finally {
    db.close();
  }
});

it("persists hide and collapse, merges partial updates, and hides legacy finished users by default", async () => {
  const { db, patch, get } = await fixture();
  try {
    const hidden = await patch({ revision: 0, hidden: true });
    assert.equal(hidden.hidden, true);
    assert.equal(hidden.collapsed, false);
    const merged = await patch({ revision: 0, collapsed: true });
    assert.equal(merged.hidden, true);
    assert.equal(merged.collapsed, true);
    const skipped = await patch({ revision: 0, skip: "brand" });
    assert.equal(skipped.hidden, true);
    assert.equal(skipped.collapsed, true);
    assert.deepEqual(skipped.skipped, ["brand"]);
    assert.equal((await get()).hidden, true);
    const restored = await patch({
      revision: 0,
      hidden: false,
      collapsed: false,
    });
    assert.equal(restored.hidden, false);
    assert.equal(restored.collapsed, false);
    db.exec(`
      INSERT INTO onboarding_profiles
        (workspace_id,user_id,flow_version,step,status,skipped_json,draft_json,profile_json,revision,created_at,updated_at)
        VALUES ('x','other',1,'finish','completed','[]','{}','{}',1,0,0);
    `);
    const legacy = await get("other", "x");
    assert.equal(legacy.hidden, true);
  } finally {
    db.close();
  }
});

it("keeps preferences isolated per user and workspace", async () => {
  const { db, patch, get } = await fixture();
  try {
    await patch({ revision: 0, hidden: true, skip: "thread" }, "owner", "w");
    db.exec(`
      INSERT INTO projects(id,workspace_id,name,created_at)
        VALUES ('py','y','Y project',10);
    `);
    const otherWorkspace = await get("owner", "y");
    assert.equal(otherWorkspace.hidden, false);
    assert.deepEqual(otherWorkspace.skipped, []);
    assert.equal(otherWorkspace.completed, 1);
  } finally {
    db.close();
  }
});
