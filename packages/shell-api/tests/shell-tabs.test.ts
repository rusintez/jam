import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, it } from "vitest";
import {
  createShellTab,
  deleteShellTab,
  listShellTabs,
} from "../src/sandboxes/shell";
import type { IUserRow } from "../src/db/rows";
import type { Env } from "../src/env";
import type { IWorkspaceAccess } from "../src/workspaces/runtime";

const access: IWorkspaceAccess = {
  userId: "u1",
  workspaceId: "w",
  accountId: "a",
  sandbox: {
    id: "sb",
    workspaceId: "w",
    name: "Main",
    isDefault: true,
    status: "running",
    spriteName: "shell-w-sb",
    createdAt: 1,
  },
};

const actor = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
} as IUserRow;

const fixture = () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE resources (id TEXT PRIMARY KEY, owner_user_id TEXT);");
  for (const file of ["0023_sandbox_shell_sessions", "0024_shell_tabs"]) {
    db.exec(
      readFileSync(
        new URL(`../migrations/${file}.sql`, import.meta.url),
        "utf8",
      ),
    );
  }
  return db;
};

const envFor = (db: DatabaseSync) =>
  ({
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: SQLInputValue[]) => ({
          first: () => db.prepare(sql).get(...args) ?? null,
          all: () => ({ results: db.prepare(sql).all(...args) }),
          run: () => ({ meta: db.prepare(sql).run(...args) }),
        }),
      }),
    },
  }) as unknown as Env;

describe("workspace shell tabs", () => {
  it("creates, lists, and deletes terminal tabs", async () => {
    const db = fixture();
    const env = envFor(db);
    try {
      const first = await createShellTab(env, access, actor);
      assert.equal(first.title, "Shell 1");
      const second = await createShellTab(env, access, actor);
      assert.equal(second.title, "Shell 2");
      assert.deepEqual(
        (await listShellTabs(env, access)).map(tab => tab.title),
        ["Shell 1", "Shell 2"],
      );
      await deleteShellTab(env, access, first.id);
      assert.deepEqual(
        (await listShellTabs(env, access)).map(tab => tab.id),
        [second.id],
      );
      await assert.rejects(() => deleteShellTab(env, access, first.id));
    } finally {
      db.close();
    }
  });
});

describe("workspace shell tab migration", () => {
  it("migrates the legacy single shell session into a tab", async () => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(
        "CREATE TABLE resources (id TEXT PRIMARY KEY, owner_user_id TEXT);",
      );
      db.exec(
        readFileSync(
          new URL(
            "../migrations/0023_sandbox_shell_sessions.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      db.prepare(
        `INSERT INTO sandbox_shell_sessions
          (workspace_id, sandbox_id, session_id, updated_at)
         VALUES ('w', 'sb', 'old-session', 123)`,
      ).run();
      db.exec(
        readFileSync(
          new URL("../migrations/0024_shell_tabs.sql", import.meta.url),
          "utf8",
        ),
      );
      const row = db
        .prepare(
          "SELECT title, session_id FROM sandbox_shell_tabs WHERE workspace_id = 'w'",
        )
        .get() as { title: string; session_id: string };
      assert.equal(row.title, "Shell 1");
      assert.equal(row.session_id, "old-session");
      assert.equal(
        db
          .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sandbox_shell_sessions'",
          )
          .get(),
        undefined,
      );
    } finally {
      db.close();
    }
  });
});
