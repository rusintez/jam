import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  encodeAuditCursor,
  listWorkspaceAudit,
  redactAuditValue,
} from "../src/audit/service";
import type { Env } from "../src/env";
import { ShellServiceError } from "../src/mcp/service/core";

type IAuditRow = {
  id: string;
  kind: string;
  thread_id: string | null;
  thread_title: string | null;
  actor_user_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  data_json: string;
  created_at: number;
};

const row = (id: string, overrides: Partial<IAuditRow> = {}): IAuditRow => ({
  id,
  kind: "artifact.deleted",
  thread_id: "t-1",
  thread_title: "Design thread",
  actor_user_id: "owner",
  actor_name: "Owner",
  actor_email: "owner@example.com",
  data_json: '{"artifactId":"a-1"}',
  created_at: 100,
  ...overrides,
});

type IRecorded = { sql: string; binds: unknown[] };

const fakeEnv = (role: "principal" | "member" | "none", rows: IAuditRow[]) => {
  const queries: IRecorded[] = [];
  const db = {
    prepare: (sql: string) => {
      const recorded: IRecorded = { sql, binds: [] };
      queries.push(recorded);
      return {
        bind: (...binds: unknown[]) => {
          recorded.binds = binds;
          return {
            first: async () => {
              if (sql.includes("FROM workspaces")) {
                return role === "none"
                  ? null
                  : {
                      id: "ws-1",
                      account_id: "acc-1",
                      name: "Workspace",
                      slug: "workspace",
                    };
              }
              if (sql.includes("FROM accounts")) {
                return { principal_user_id: "owner" };
              }
              if (sql.includes("FROM threads")) {
                return role === "member" ? { ok: 1 } : null;
              }
              return null;
            },
            all: async () => ({
              results: sql.includes("FROM audit_events") ? rows : [],
            }),
          };
        },
      };
    },
  };
  return { env: { DB: db } as unknown as Env, queries };
};

const owner = {
  id: "owner",
  email: "owner@example.com",
  name: "Owner",
  picture: null,
};
const member = {
  id: "member",
  email: "member@example.com",
  name: "Member",
  picture: null,
};

const auditQuery = (queries: IRecorded[]) =>
  queries.find(query => query.sql.includes("FROM audit_events"));

describe("audit redaction", () => {
  it("redacts sensitive keys recursively and preserves arrays", () => {
    assert.deepEqual(
      redactAuditValue({
        name: "Site",
        secret: "s3cret",
        nested: {
          api_key: "k",
          keep: [1, { refresh_token: "rt", ok: true }],
        },
      }),
      {
        name: "Site",
        secret: "[redacted]",
        nested: {
          api_key: "[redacted]",
          keep: [1, { refresh_token: "[redacted]", ok: true }],
        },
      },
    );
    assert.equal(redactAuditValue("plain"), "plain");
  });
});

describe("listWorkspaceAudit", () => {
  it("returns principal events with actor, thread, redaction, and next cursor", async () => {
    const rows = [
      row("aud-3", {
        created_at: 300,
        data_json: '{"token":"abc","artifactId":"a-1"}',
      }),
      row("aud-2", { created_at: 200, data_json: "not json" }),
      row("aud-1", { created_at: 100 }),
    ];
    const { env, queries } = fakeEnv("principal", rows);
    const result = await listWorkspaceAudit(env, owner, "ws-1", { limit: 2 });
    assert.equal(result.events.length, 2);
    assert.deepEqual(result.events[0], {
      id: "aud-3",
      kind: "artifact.deleted",
      threadId: "t-1",
      threadTitle: "Design thread",
      actorUserId: "owner",
      actorName: "Owner",
      actorEmail: "owner@example.com",
      data: { token: "[redacted]", artifactId: "a-1" },
      createdAt: 300,
    });
    assert.deepEqual(result.events[1]?.data, {});
    assert.equal(
      result.nextCursor,
      encodeAuditCursor({ createdAt: 200, id: "aud-2" }),
    );
    assert.equal(auditQuery(queries)?.binds.at(-1), 3);
  });
});

describe("listWorkspaceAudit filters", () => {
  it("passes cursor and filters and clamps limits", async () => {
    const { env, queries } = fakeEnv("principal", [row("aud-1")]);
    const result = await listWorkspaceAudit(env, owner, "ws-1", {
      limit: 500,
      before: "900_aud-9",
      kind: "artifact._",
      threadId: "t-1",
      actorUserId: "owner",
    });
    assert.equal(result.nextCursor, null);
    const query = auditQuery(queries);
    assert.match(query!.sql, /a\.kind LIKE \? ESCAPE/);
    assert.deepEqual(query!.binds, [
      "ws-1",
      900,
      900,
      "aud-9",
      "t-1",
      "owner",
      "artifact.\\_%",
      101,
    ]);
    const beforeClamped = queries.length;
    const clamped = await listWorkspaceAudit(env, owner, "ws-1", { limit: 0 });
    assert.equal(clamped.events.length, 1);
    assert.equal(auditQuery(queries.slice(beforeClamped))?.binds.at(-1), 2);
  });
});

describe("listWorkspaceAudit errors", () => {
  it("rejects invalid cursors, non-principals, and missing workspaces", async () => {
    await assert.rejects(
      () =>
        listWorkspaceAudit(fakeEnv("principal", []).env, owner, "ws-1", {
          before: "bad",
        }),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 400,
    );
    await assert.rejects(
      () => listWorkspaceAudit(fakeEnv("member", []).env, member, "ws-1"),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 403,
    );
    await assert.rejects(
      () => listWorkspaceAudit(fakeEnv("none", []).env, member, "ws-1"),
      (error: unknown) =>
        error instanceof ShellServiceError && error.status === 403,
    );
  });
});
