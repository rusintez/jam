import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { getResourceLinks, linkMentionedResources } from "../src/db/threads";
import { FakeD1 } from "./helpers/fake-boards-env";

const SCHEMA = `
  CREATE TABLE resources (
    id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, kind TEXT NOT NULL,
    name TEXT NOT NULL, config_json TEXT NOT NULL DEFAULT '{}',
    owner_user_id TEXT NOT NULL, created_at INTEGER NOT NULL, archived_at INTEGER
  );
  CREATE TABLE thread_resource_links (
    thread_id TEXT NOT NULL, resource_id TEXT NOT NULL,
    access_json TEXT NOT NULL DEFAULT '{}', added_by TEXT NOT NULL,
    created_at INTEGER NOT NULL, PRIMARY KEY (thread_id, resource_id)
  );
  CREATE TABLE computers (id TEXT PRIMARY KEY, status TEXT);
`;

const SEED_ROWS = `
  INSERT INTO resources
    (id, workspace_id, kind, name, config_json, owner_user_id, created_at, archived_at)
  VALUES
    ('res-design', 'ws-1', 'design', 'Pricing page v3', '{}', 'u-principal', 1, NULL),
    ('res-board', 'ws-1', 'jam_board', 'Launch checklist', '{}', 'u-principal', 2, NULL),
    ('res-archived', 'ws-1', 'file', 'Old brief', '{}', 'u-principal', 3, 99),
    ('res-elsewhere', 'ws-2', 'file', 'Elsewhere', '{}', 'u-principal', 4, NULL);
`;

const ACCESS = { inspect: true, use: false, write: false };

const setup = () => {
  const db = new FakeD1();
  db.exec(SCHEMA);
  db.exec(SEED_ROWS);
  return db as unknown as D1Database;
};

const linkFor = (
  db: D1Database,
  resourceIds: string[],
  addedBy = "u-principal",
) =>
  linkMentionedResources(db, {
    threadId: "t-1",
    workspaceId: "ws-1",
    resourceIds,
    addedBy,
    now: 1000,
  });

const linkRows = async (db: D1Database) =>
  (await getResourceLinks(db, "t-1"))
    .map(link => ({
      id: link.resourceId,
      addedBy: link.addedBy,
      access: link.access,
    }))
    .toSorted((a, b) => a.id.localeCompare(b.id));

describe("mention auto-linking", () => {
  it("links active workspace resources with inspect-only access", async () => {
    const db = setup();
    const inserted = await linkFor(db, [
      "res-design",
      "res-board",
      "res-design",
      "res-archived",
      "res-elsewhere",
      "missing",
    ]);
    assert.deepEqual(inserted, ["res-design", "res-board"]);
    assert.deepEqual(await linkRows(db), [
      { id: "res-board", addedBy: "u-principal", access: ACCESS },
      { id: "res-design", addedBy: "u-principal", access: ACCESS },
    ]);
  });

  it("keeps existing links and their access untouched", async () => {
    const db = setup();
    await db
      .prepare(
        `INSERT INTO thread_resource_links
          (thread_id, resource_id, access_json, added_by, created_at)
         VALUES ('t-1', 'res-design', ?, 'u-member', 5)`,
      )
      .bind(JSON.stringify({ inspect: true, use: true, write: false }))
      .run();
    const inserted = await linkFor(db, ["res-design", "res-board"]);
    assert.deepEqual(inserted, ["res-board"]);
    const design = (await getResourceLinks(db, "t-1")).find(
      link => link.resourceId === "res-design",
    );
    assert.equal(design?.access.use, true);
    assert.equal(design?.addedBy, "u-member");
  });

  it("does nothing without resource ids", async () => {
    const db = setup();
    assert.deepEqual(await linkFor(db, []), []);
    assert.deepEqual(await getResourceLinks(db, "t-1"), []);
  });
});
