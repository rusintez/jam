import type { Env } from "../../env";

type CommentRow = {
  id: string;
  x: number;
  y: number;
  objectId: string | null;
  resolvedAt: number | null;
  body: string | null;
  authorId: string | null;
  createdAt: number | null;
};

const commentFilter = (resolved: boolean | undefined) =>
  resolved === undefined
    ? ""
    : resolved
      ? "AND t.resolved_at IS NOT NULL"
      : "AND t.resolved_at IS NULL";

const readCommentRows = async (
  db: Env["DB"],
  docId: string,
  resolved: boolean | undefined,
) =>
  db
    .prepare(
      `SELECT t.id, t.x, t.y, t.anchor_object_id AS objectId,
              t.resolved_at AS resolvedAt, m.body, m.author_id AS authorId,
              m.created_at AS createdAt
       FROM comment_threads t
       LEFT JOIN comment_messages m ON m.thread_id = t.id
       WHERE t.doc_id = ? ${commentFilter(resolved)}
       ORDER BY t.updated_at DESC, m.created_at ASC LIMIT 60`,
    )
    .bind(docId)
    .all<CommentRow>();

const threadsFromRows = (rows: readonly CommentRow[]) => {
  const threads = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const thread = threads.get(row.id) ?? {
      id: row.id,
      x: row.x,
      y: row.y,
      objectId: row.objectId,
      resolvedAt: row.resolvedAt,
      messages: [],
    };
    if (row.body) {
      (thread.messages as Record<string, unknown>[]).push({
        body: row.body.slice(0, 800),
        authorId: row.authorId,
        createdAt: row.createdAt,
      });
    }
    threads.set(row.id, thread);
  }
  return [...threads.values()];
};

export const readBoardComments = async (
  db: Env["DB"],
  docId: string | null,
  args: unknown,
) => {
  if (!docId) return null;
  const resolved = (args as { resolved?: boolean }).resolved;
  const rows = await readCommentRows(db, docId, resolved);
  return { threads: threadsFromRows(rows.results) };
};
