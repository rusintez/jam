import type { IInboxRow } from "../contracts";

export const loadInboxReads = async (
  db: D1Database,
  userId: string,
  workspaceId: string,
  inbox: readonly IInboxRow[],
) => {
  const visible = new Set(inbox.map(row => row.threadId));
  if (!visible.size) return {};
  const { results } = await db
    .prepare(
      `SELECT r.thread_id, r.read_through FROM inbox_reads r
       JOIN threads t ON t.id = r.thread_id
       WHERE r.user_id = ? AND t.workspace_id = ?`,
    )
    .bind(userId, workspaceId)
    .all<{ thread_id: string; read_through: number }>();
  return Object.fromEntries(
    results
      .filter(row => visible.has(row.thread_id))
      .map(row => [row.thread_id, row.read_through]),
  );
};

export const recordInboxRead = async (
  db: D1Database,
  userId: string,
  threadId: string,
  readThrough: number,
) => {
  await db
    .prepare(
      `INSERT INTO inbox_reads (user_id, thread_id, read_through)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, thread_id) DO UPDATE SET read_through = excluded.read_through
       WHERE excluded.read_through > inbox_reads.read_through`,
    )
    .bind(userId, threadId, readThrough)
    .run();
};
