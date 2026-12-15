import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { initAgentTables } from "../src/agent/storage";
import {
  AGENT_ACTIVITY_STATUSES,
  AGENT_SUBAGENT_STATUSES,
} from "../src/agent/status";

type SqlStorage = DurableObjectState["storage"]["sql"];

const makeSql = (legacy: Record<string, string> = {}) => {
  const statements: string[] = [];
  const exec = (sql: string, ..._args: unknown[]) => {
    statements.push(sql);
    if (sql.startsWith("PRAGMA table_info(agent_messages)")) {
      return {
        toArray: () => [
          { name: "attachments" },
          { name: "applied_at" },
          { name: "suggestions" },
        ],
      };
    }
    if (sql.startsWith("PRAGMA table_info(agent_subagents)")) {
      return {
        toArray: () => [{ name: "session_id" }, { name: "delivered_at" }],
      };
    }
    if (sql.includes("SELECT sql FROM sqlite_master")) {
      const table = _args[0] as string;
      return {
        toArray: () =>
          table in legacy
            ? [{ sql: legacy[table] }]
            : [{ sql: "CHECK ( status IN ('running') )" }],
      };
    }
    return { toArray: () => [] };
  };
  return { sql: { exec } as unknown as SqlStorage, statements };
};

describe("agent storage status constraints", () => {
  it("defines constrained activity and subagent schemas", () => {
    const { sql, statements } = makeSql();
    initAgentTables(sql);
    const all = statements.join("\n");
    assert.match(all, /agent_activity[\s\S]*CHECK \(status IN \(/);
    assert.match(all, /agent_subagents[\s\S]*CHECK \(status IN \(/);
    assert.equal(all.includes("ALTER TABLE agent_activity RENAME"), false);
    assert.equal(all.includes("ALTER TABLE agent_subagents RENAME"), false);
  });

  it("migrates legacy activity and subagent tables with fallback statuses", () => {
    const { sql, statements } = makeSql({
      agent_activity: "CREATE TABLE agent_activity (status TEXT NOT NULL)",
      agent_subagents: "CREATE TABLE agent_subagents (status TEXT NOT NULL)",
      agent_runs:
        "CREATE TABLE agent_runs (status TEXT NOT NULL CHECK (status IN ('running')))",
    });
    initAgentTables(sql);
    const all = statements.join("\n");
    assert.match(
      all,
      /ALTER TABLE agent_activity RENAME TO agent_activity_legacy/,
    );
    assert.match(
      all,
      /ALTER TABLE agent_subagents RENAME TO agent_subagents_legacy/,
    );
    assert.match(all, /FROM agent_activity_legacy/);
    assert.match(all, /FROM agent_subagents_legacy/);
    assert.match(all, /ELSE 'error'/);
    assert.equal(
      statements.some(statement => statement.includes("agent_runs_legacy")),
      false,
    );
  });

  it("keeps activity and subagent status unions aligned with storage", () => {
    assert.deepEqual(AGENT_ACTIVITY_STATUSES, [
      "running",
      "done",
      "error",
      "timeout",
      "aborted",
      "interrupted",
    ]);
    assert.deepEqual(AGENT_SUBAGENT_STATUSES, ["running", "done", "error"]);
  });
});
