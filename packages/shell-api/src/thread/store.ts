import type { IThreadEvent, IThreadMessage, IThreadRun } from "../contracts";

export type IThreadSql = DurableObjectState["storage"]["sql"];

const initApprovalStore = (sql: IThreadSql) => {
  sql.exec(
    `CREATE TABLE IF NOT EXISTS thread_approvals (
      approval_id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      task_id TEXT NOT NULL,
      signal_key TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      risk TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      args_preview TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      decided_by TEXT,
      decided_at INTEGER,
      reason TEXT
    )`,
  );
};

const initBoardAgentStores = (sql: IThreadSql) => {
  sql.exec(
    `CREATE TABLE IF NOT EXISTS board_context_snapshots (
      board_id TEXT PRIMARY KEY,
      snapshot_json TEXT NOT NULL,
      rev INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
  );
  sql.exec(
    `CREATE TABLE IF NOT EXISTS board_comment_agent_runs (
      trigger_message_id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      reply_message_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
  );
};

export const initThreadStore = (sql: IThreadSql) => {
  sql.exec(
    `CREATE TABLE IF NOT EXISTS thread_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
  );
  sql.exec(
    `CREATE TABLE IF NOT EXISTS thread_messages (
      id TEXT PRIMARY KEY,
      seq INTEGER NOT NULL,
      client_mutation_id TEXT,
      message_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
  );
  sql.exec(
    `CREATE UNIQUE INDEX IF NOT EXISTS thread_messages_mutation
     ON thread_messages(client_mutation_id)`,
  );
  sql.exec(
    `CREATE TABLE IF NOT EXISTS thread_runs (
      id TEXT PRIMARY KEY,
      started_at INTEGER NOT NULL,
      run_json TEXT NOT NULL
    )`,
  );
  sql.exec(
    `CREATE TABLE IF NOT EXISTS thread_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
  );
  initBoardAgentStores(sql);
  initApprovalStore(sql);
};

export const lastEventSeq = (sql: IThreadSql): number => {
  const row = sql
    .exec<{ seq: number }>(
      "SELECT COALESCE(MAX(seq), 0) AS seq FROM thread_events",
    )
    .toArray()[0];
  return row?.seq ?? 0;
};

const insertEvent = (
  sql: IThreadSql,
  seq: number,
  type: IThreadEvent["type"],
  payload: Record<string, unknown>,
  createdAt = Date.now(),
): IThreadEvent => {
  const stored = { type, ...payload };
  sql.exec(
    "INSERT INTO thread_events (seq, payload_json, created_at) VALUES (?, ?, ?)",
    seq,
    JSON.stringify(stored),
    createdAt,
  );
  return { seq, ...stored } as IThreadEvent;
};

export const appendEvent = (
  sql: IThreadSql,
  type: IThreadEvent["type"],
  payload: Record<string, unknown>,
  createdAt = Date.now(),
): IThreadEvent => {
  const next = lastEventSeq(sql) + 1;
  return insertEvent(sql, next, type, payload, createdAt);
};

export const appendMessageEvent = (
  sql: IThreadSql,
  type: "message.created" | "message.updated",
  message: IThreadMessage,
): IThreadEvent => {
  const next = lastEventSeq(sql) + 1;
  return insertEvent(sql, next, type, { message }, message.createdAt);
};

export const saveMessage = (sql: IThreadSql, message: IThreadMessage) => {
  sql.exec(
    `INSERT OR REPLACE INTO thread_messages
      (id, seq, client_mutation_id, message_json, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    message.id,
    message.seq,
    message.clientMutationId ?? null,
    JSON.stringify(message),
    message.createdAt,
  );
};

export const appendMessage = (
  sql: IThreadSql,
  draft: Omit<IThreadMessage, "seq">,
): { event: IThreadEvent; message: IThreadMessage } => {
  const seq = lastEventSeq(sql) + 1;
  const message: IThreadMessage = { ...draft, seq };
  const event = appendMessageEvent(sql, "message.created", message);
  saveMessage(sql, message);
  return { event, message };
};

export const updateMessage = (
  sql: IThreadSql,
  message: IThreadMessage,
): IThreadEvent => {
  const event = appendMessageEvent(sql, "message.updated", message);
  saveMessage(sql, message);
  return event;
};

export const findMessageByMutation = (
  sql: IThreadSql,
  clientMutationId: string,
): IThreadMessage | null => {
  const row = sql
    .exec<{ message_json: string }>(
      "SELECT message_json FROM thread_messages WHERE client_mutation_id = ?",
      clientMutationId,
    )
    .toArray()[0];
  return row ? (JSON.parse(row.message_json) as IThreadMessage) : null;
};

export const listMessages = (sql: IThreadSql): IThreadMessage[] =>
  sql
    .exec<{ message_json: string }>(
      "SELECT message_json FROM thread_messages ORDER BY seq ASC",
    )
    .toArray()
    .map(row => JSON.parse(row.message_json) as IThreadMessage);

export const listMessagePage = (
  sql: IThreadSql,
  input: { limit: number; before: number | null },
): { messages: IThreadMessage[]; nextBefore: number | null } => {
  const rows =
    input.before === null
      ? sql
          .exec<{ seq: number; message_json: string }>(
            "SELECT seq, message_json FROM thread_messages ORDER BY seq DESC LIMIT ?",
            input.limit + 1,
          )
          .toArray()
      : sql
          .exec<{ seq: number; message_json: string }>(
            "SELECT seq, message_json FROM thread_messages WHERE seq < ? ORDER BY seq DESC LIMIT ?",
            input.before,
            input.limit + 1,
          )
          .toArray();
  const hasMore = rows.length > input.limit;
  const pageRows = rows.slice(0, input.limit).toReversed();
  const oldest = pageRows[0]?.seq ?? null;
  return {
    messages: pageRows.map(
      row => JSON.parse(row.message_json) as IThreadMessage,
    ),
    nextBefore: hasMore ? oldest : null,
  };
};

export const listEvents = (sql: IThreadSql, after: number): IThreadEvent[] =>
  sql
    .exec<{ seq: number; payload_json: string }>(
      "SELECT seq, payload_json FROM thread_events WHERE seq > ? ORDER BY seq ASC",
      after,
    )
    .toArray()
    .map(
      row =>
        ({
          seq: row.seq,
          ...(JSON.parse(row.payload_json) as Record<string, unknown>),
        }) as IThreadEvent,
    );

export const saveRun = (sql: IThreadSql, run: IThreadRun) => {
  sql.exec(
    `INSERT OR REPLACE INTO thread_runs (id, started_at, run_json)
     VALUES (?, ?, ?)`,
    run.id,
    run.startedAt,
    JSON.stringify(run),
  );
};

export const listRuns = (sql: IThreadSql): IThreadRun[] =>
  sql
    .exec<{ run_json: string }>(
      "SELECT run_json FROM thread_runs ORDER BY started_at ASC",
    )
    .toArray()
    .map(row => JSON.parse(row.run_json) as IThreadRun);

export const getMeta = (sql: IThreadSql, key: string): string | null => {
  const row = sql
    .exec<{ value: string }>("SELECT value FROM thread_meta WHERE key = ?", key)
    .toArray()[0];
  return row?.value ?? null;
};

export const hasMeta = (sql: IThreadSql, key: string) =>
  Boolean(
    sql
      .exec<{ value: string }>(
        "SELECT value FROM thread_meta WHERE key = ?",
        key,
      )
      .toArray()[0],
  );

export const setMeta = (sql: IThreadSql, key: string, value: string) => {
  sql.exec(
    "INSERT OR REPLACE INTO thread_meta (key, value) VALUES (?, ?)",
    key,
    value,
  );
};
