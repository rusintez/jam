import { z } from "zod";
import type { IAuditEvent, IAuditList } from "../contracts";
import type { Env } from "../env";
import {
  ensurePrincipal,
  fail,
  requireWorkspace,
  type IMcpActor,
} from "../mcp/service/core";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const SENSITIVE_KEY =
  /(secret|token|password|passwd|credential|api[-_]?key|private[-_]?key|authorization)/i;
const zAuditData = z.record(z.string(), z.unknown());
type IAuditData = z.infer<typeof zAuditData>;

export const redactAuditValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(redactAuditValue);
  const record = zAuditData.safeParse(value);
  if (!record.success) return value;
  const result: IAuditData = {};
  for (const [key, entry] of Object.entries(record.data)) {
    result[key] = SENSITIVE_KEY.test(key)
      ? "[redacted]"
      : redactAuditValue(entry);
  }
  return result;
};

const parseData = (raw: string): IAuditData => {
  try {
    const parsed: unknown = JSON.parse(raw);
    const record = zAuditData.safeParse(parsed);
    if (record.success) {
      return redactAuditValue(record.data) as IAuditData;
    }
  } catch {
    // Ignore malformed audit payloads.
  }
  return {};
};

export const encodeAuditCursor = (event: { createdAt: number; id: string }) =>
  `${event.createdAt}_${event.id}`;

const parseCursor = (raw: string) => {
  const index = raw.indexOf("_");
  if (index <= 0) fail("Invalid audit cursor", 400);
  const createdAt = Number(raw.slice(0, index));
  const id = raw.slice(index + 1);
  if (!Number.isInteger(createdAt) || createdAt < 0 || !id) {
    return fail("Invalid audit cursor", 400);
  }
  return { createdAt, id };
};

const escapeLike = (value: string) =>
  value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");

const normalizeLimit = (limit?: number) =>
  typeof limit === "number" && Number.isFinite(limit)
    ? Math.min(Math.max(Math.trunc(limit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;

export type IAuditQuery = {
  limit?: number;
  before?: string;
  kind?: string;
  threadId?: string;
  actorUserId?: string;
};

const buildWhere = (workspaceId: string, query: IAuditQuery) => {
  const clauses = ["a.workspace_id = ?"];
  const binds: (string | number)[] = [workspaceId];
  if (query.before) {
    const cursor = parseCursor(query.before);
    clauses.push("(a.created_at < ? OR (a.created_at = ? AND a.id < ?))");
    binds.push(cursor.createdAt, cursor.createdAt, cursor.id);
  }
  if (query.threadId) {
    clauses.push("a.thread_id = ?");
    binds.push(query.threadId);
  }
  if (query.actorUserId) {
    clauses.push("a.actor_user_id = ?");
    binds.push(query.actorUserId);
  }
  const kind = query.kind?.trim();
  if (kind) {
    clauses.push("a.kind LIKE ? ESCAPE '\\'");
    binds.push(`${escapeLike(kind)}%`);
  }
  return { where: clauses.join(" AND "), binds };
};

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

const toAuditEvent = (row: IAuditRow): IAuditEvent => ({
  id: row.id,
  kind: row.kind,
  threadId: row.thread_id,
  threadTitle: row.thread_title,
  actorUserId: row.actor_user_id,
  actorName: row.actor_name,
  actorEmail: row.actor_email,
  data: parseData(row.data_json),
  createdAt: row.created_at,
});

export const listWorkspaceAudit = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  query: IAuditQuery = {},
): Promise<IAuditList> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const limit = normalizeLimit(query.limit);
  const { where, binds } = buildWhere(workspaceId, query);
  const rows = await env.DB.prepare(
    `SELECT a.id, a.kind, a.thread_id, a.created_at, a.actor_user_id, a.data_json,
            u.name AS actor_name, u.email AS actor_email, t.title AS thread_title
     FROM audit_events a
     LEFT JOIN users u ON u.id = a.actor_user_id
     LEFT JOIN threads t ON t.id = a.thread_id
     WHERE ${where}
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ?`,
  )
    .bind(...binds, limit + 1)
    .all<IAuditRow>();
  const page = rows.results.slice(0, limit);
  const last = page[page.length - 1];
  return {
    events: page.map(toAuditEvent),
    nextCursor:
      rows.results.length > limit && last
        ? encodeAuditCursor({ createdAt: last.created_at, id: last.id })
        : null,
  };
};
