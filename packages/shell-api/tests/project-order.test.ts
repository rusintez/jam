import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "vitest";
import type { Env } from "../src/env";
import {
  createProject,
  reorderProjects,
} from "../src/mcp/service/manage-projects";
import { ShellServiceError } from "../src/mcp/service/core";
import { FakeD1, createFakeNamespace } from "./helpers/fake-boards-env";

const migration = (name: string) =>
  readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), "utf8");

const seed = (db: FakeD1) => {
  db.exec(migration("0001_init"));
  db.exec(migration("0018_project_appearance"));
  db.exec("ALTER TABLE projects ADD COLUMN archived_at INTEGER");
  db.exec(migration("0029_project_order"));
  db.exec(`
    INSERT INTO users(id,email,name,created_at) VALUES
      ('u-principal','alex@example.com','Alex',1),
      ('u-member','sam@example.com','Sam',2);
    INSERT INTO accounts(id,name,principal_user_id,created_at)
      VALUES ('acc-1','Acme','u-principal',1);
    INSERT INTO workspaces(id,account_id,name,slug,created_at)
      VALUES ('ws-1','acc-1','Workspace','ws-1',1);
    INSERT INTO threads(id,workspace_id,kind,title,created_by,created_at)
      VALUES ('t-1','ws-1','thread','Shared','u-principal',1);
    INSERT INTO thread_members(thread_id,user_id,role,created_at)
      VALUES ('t-1','u-member','member',1);
    INSERT INTO projects(id,workspace_id,name,glyph,color,created_at,position)
      VALUES
        ('p1','ws-1','One','folder','gray',1,0),
        ('p2','ws-1','Two','folder','gray',2,1),
        ('p3','ws-1','Three','folder','gray',3,2);
  `);
};

const createEnv = (db: FakeD1, events: unknown[]) =>
  ({
    DB: db as unknown as D1Database,
    WORKSPACE: createFakeNamespace(async (_name, request) => {
      events.push(await request.clone().json());
      return Response.json({ ok: true });
    }),
    ENVIRONMENT: "test",
  }) as unknown as Env;

const actor = (id: string, email: string, name: string) => ({
  id,
  email,
  name,
  picture: null,
});

const setup = () => {
  const db = new FakeD1();
  seed(db);
  const events: unknown[] = [];
  return {
    db,
    env: createEnv(db, events),
    events,
    principal: actor("u-principal", "alex@example.com", "Alex"),
    member: actor("u-member", "sam@example.com", "Sam"),
  };
};

const positions = (db: FakeD1) =>
  (
    db.db
      .prepare("SELECT id, position FROM projects ORDER BY position ASC")
      .all() as { id: string; position: number }[]
  ).map(row => ({ id: row.id, position: row.position }));

describe("project reordering", () => {
  it("persists the requested order and broadcasts an event", async () => {
    const { db, env, events, principal } = setup();
    const ordered = await reorderProjects(env, principal, "ws-1", {
      projectIds: ["p3", "p1", "p2"],
    });
    assert.deepEqual(
      ordered.map(project => project.id),
      ["p3", "p1", "p2"],
    );
    assert.deepEqual(positions(db), [
      { id: "p3", position: 0 },
      { id: "p1", position: 1 },
      { id: "p2", position: 2 },
    ]);
    assert.deepEqual(events, [
      {
        type: "project.reordered",
        workspaceId: "ws-1",
        projectIds: ["p3", "p1", "p2"],
      },
    ]);
  });

  it("keeps omitted projects after the requested ones", async () => {
    const { db, env, principal } = setup();
    const ordered = await reorderProjects(env, principal, "ws-1", {
      projectIds: ["p3"],
    });
    assert.deepEqual(
      ordered.map(project => project.id),
      ["p3", "p1", "p2"],
    );
    assert.deepEqual(positions(db), [
      { id: "p3", position: 0 },
      { id: "p1", position: 1 },
      { id: "p2", position: 2 },
    ]);
  });
});

describe("project reorder defaults and validation", () => {
  it("appends new projects at the end", async () => {
    const { db, env, principal } = setup();
    const created = await createProject(env, principal, "ws-1", {
      name: "Four",
    });
    assert.equal(positions(db).find(row => row.id === created.id)?.position, 3);
  });

  it("rejects duplicate, unknown, and non-principal reorders", async () => {
    const { env, principal, member } = setup();
    await assert.rejects(
      reorderProjects(env, principal, "ws-1", {
        projectIds: ["p1", "p1"],
      }),
      ShellServiceError,
    );
    await assert.rejects(
      reorderProjects(env, principal, "ws-1", { projectIds: ["nope"] }),
      ShellServiceError,
    );
    await assert.rejects(
      reorderProjects(env, member, "ws-1", { projectIds: ["p1"] }),
      ShellServiceError,
    );
  });
});
