import { AGENT_ACTIVITY_STATUSES, AGENT_SUBAGENT_STATUSES } from "./status";

type SqlStorage = DurableObjectState["storage"]["sql"];

const statusList = (statuses: readonly string[]) =>
  statuses.map(status => `'${status}'`).join(", ");

const ACTIVITY_CHECK = statusList(AGENT_ACTIVITY_STATUSES);
const SUBAGENT_CHECK = statusList(AGENT_SUBAGENT_STATUSES);

export function initAgentTables(sql: SqlStorage) {
  sql.exec(
    `CREATE TABLE IF NOT EXISTS agent_messages (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      actions TEXT NOT NULL DEFAULT '[]',
      suggestions TEXT NOT NULL DEFAULT '[]',
      attachments TEXT NOT NULL DEFAULT '[]',
      applied_at INTEGER,
      created_at INTEGER NOT NULL
    )`,
  );
  const columns = sql
    .exec<{ name: string }>("PRAGMA table_info(agent_messages)")
    .toArray();
  if (!columns.some(column => column.name === "attachments")) {
    sql.exec(
      "ALTER TABLE agent_messages ADD COLUMN attachments TEXT NOT NULL DEFAULT '[]'",
    );
  }
  if (!columns.some(column => column.name === "applied_at")) {
    sql.exec("ALTER TABLE agent_messages ADD COLUMN applied_at INTEGER");
  }
  if (!columns.some(column => column.name === "suggestions")) {
    sql.exec(
      "ALTER TABLE agent_messages ADD COLUMN suggestions TEXT NOT NULL DEFAULT '[]'",
    );
  }
  initSupportTables(sql);
}

function initSupportTables(sql: SqlStorage) {
  sql.exec(
    `CREATE TABLE IF NOT EXISTS agent_activity (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      label TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN (${ACTIVITY_CHECK})),
      created_at INTEGER NOT NULL
    )`,
  );
  ensureActivityStatusConstraint(sql);
  sql.exec(
    `CREATE TABLE IF NOT EXISTS agent_memory (
      id TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    )`,
  );
  sql.exec(
    `CREATE TABLE IF NOT EXISTS agent_board_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      rev INTEGER NOT NULL,
      snapshot TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
  );
  sql.exec(
    `CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      deadline_at INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (
        status IN ('running', 'done', 'error', 'timeout', 'aborted', 'recovered')
      )
    )`,
  );
  ensureRunStatusConstraint(sql);
  initSubagentTable(sql);
  initEventsTable(sql);
}

function initEventsTable(sql: SqlStorage) {
  sql.exec(
    `CREATE TABLE IF NOT EXISTS agent_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
  );
  sql.exec(
    "UPDATE agent_activity SET status = 'interrupted' WHERE status = 'running'",
  );
}

const tableSql = (sql: SqlStorage, table: string) =>
  sql
    .exec<{ sql: string }>(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?",
      table,
    )
    .toArray()[0]?.sql;

const hasStatusCheck = (sqlText: string | undefined) =>
  Boolean(sqlText && /CHECK\s*\(\s*status\s+IN/i.test(sqlText));

function ensureActivityStatusConstraint(sql: SqlStorage) {
  if (hasStatusCheck(tableSql(sql, "agent_activity"))) return;
  sql.exec("DROP TABLE IF EXISTS agent_activity_legacy");
  sql.exec("ALTER TABLE agent_activity RENAME TO agent_activity_legacy");
  sql.exec(
    `CREATE TABLE agent_activity (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      label TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN (${ACTIVITY_CHECK})),
      created_at INTEGER NOT NULL
    )`,
  );
  sql.exec(`
    INSERT INTO agent_activity (id, kind, label, status, created_at)
    SELECT id, kind, label,
      CASE
        WHEN status IN (${ACTIVITY_CHECK}) THEN status
        ELSE 'error'
      END,
      created_at
    FROM agent_activity_legacy
  `);
  sql.exec("DROP TABLE agent_activity_legacy");
}

function ensureRunStatusConstraint(sql: SqlStorage) {
  if (hasStatusCheck(tableSql(sql, "agent_runs"))) return;
  sql.exec("DROP TABLE IF EXISTS agent_runs_legacy");
  sql.exec("ALTER TABLE agent_runs RENAME TO agent_runs_legacy");
  sql.exec(`
    CREATE TABLE agent_runs (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      deadline_at INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (
        status IN ('running', 'done', 'error', 'timeout', 'aborted', 'recovered')
      )
    )
  `);
  sql.exec(`
    INSERT INTO agent_runs (id, message_id, started_at, deadline_at, status)
    SELECT id, message_id, started_at, deadline_at,
      CASE
        WHEN status IN ('running', 'done', 'error', 'timeout', 'aborted', 'recovered')
        THEN status
        ELSE 'error'
      END
    FROM agent_runs_legacy
  `);
  sql.exec("DROP TABLE agent_runs_legacy");
}

function initSubagentTable(sql: SqlStorage) {
  sql.exec(
    `CREATE TABLE IF NOT EXISTS agent_subagents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      session_id TEXT,
      status TEXT NOT NULL CHECK (status IN (${SUBAGENT_CHECK})),
      result TEXT NOT NULL DEFAULT '',
      delivered_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
  );
  const columns = sql
    .exec<{ name: string }>("PRAGMA table_info(agent_subagents)")
    .toArray();
  if (!columns.some(column => column.name === "session_id")) {
    sql.exec("ALTER TABLE agent_subagents ADD COLUMN session_id TEXT");
  }
  if (!columns.some(column => column.name === "delivered_at")) {
    sql.exec("ALTER TABLE agent_subagents ADD COLUMN delivered_at INTEGER");
  }
  ensureSubagentStatusConstraint(sql);
}

function ensureSubagentStatusConstraint(sql: SqlStorage) {
  if (hasStatusCheck(tableSql(sql, "agent_subagents"))) return;
  sql.exec("DROP TABLE IF EXISTS agent_subagents_legacy");
  sql.exec("ALTER TABLE agent_subagents RENAME TO agent_subagents_legacy");
  sql.exec(
    `CREATE TABLE agent_subagents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      session_id TEXT,
      status TEXT NOT NULL CHECK (status IN (${SUBAGENT_CHECK})),
      result TEXT NOT NULL DEFAULT '',
      delivered_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
  );
  sql.exec(`
    INSERT INTO agent_subagents (
      id, title, session_id, status, result, delivered_at, created_at, updated_at
    )
    SELECT id, title, session_id,
      CASE
        WHEN status IN (${SUBAGENT_CHECK}) THEN status
        ELSE 'error'
      END,
      result, delivered_at, created_at, updated_at
    FROM agent_subagents_legacy
  `);
  sql.exec("DROP TABLE agent_subagents_legacy");
}
