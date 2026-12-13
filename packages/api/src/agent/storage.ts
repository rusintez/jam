type SqlStorage = DurableObjectState["storage"]["sql"];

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
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
  );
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

function ensureRunStatusConstraint(sql: SqlStorage) {
  const row = sql
    .exec<{ sql: string }>(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'agent_runs'",
    )
    .toArray()[0];
  if (!row?.sql || /CHECK\s*\(\s*status\s+IN/i.test(row.sql)) return;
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
      status TEXT NOT NULL,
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
}
