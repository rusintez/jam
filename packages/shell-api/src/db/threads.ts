import type {
  ICollaborator,
  IThreadAgentStatus,
  IThreadResourceLink,
  IThreadSummary,
} from "../contracts";
import {
  toThreadSummary,
  type IThreadRow,
  type IUserRow,
  type IWorkspaceRow,
} from "./rows";

export type IThreadAccess = {
  thread: IThreadRow;
  workspace: IWorkspaceRow;
  role: "principal" | "member";
};

export const getThreadCollaborators = async (
  db: D1Database,
  threadId: string,
  fallbackUserId: string,
): Promise<ICollaborator[]> => {
  const rows = await db
    .prepare(
      `SELECT u.id AS id, u.name AS name, u.picture AS picture
       FROM thread_members tm JOIN users u ON u.id = tm.user_id
       WHERE tm.thread_id = ? ORDER BY tm.created_at ASC`,
    )
    .bind(threadId)
    .all<IUserRow>();
  if (rows.results.length > 0) {
    return rows.results.map(user => ({
      userId: user.id,
      name: user.name,
      picture: user.picture,
    }));
  }
  const fallback = await db
    .prepare("SELECT id, name, picture FROM users WHERE id = ?")
    .bind(fallbackUserId)
    .first<IUserRow>();
  return fallback
    ? [{ userId: fallback.id, name: fallback.name, picture: fallback.picture }]
    : [];
};

export const getThreadById = async (db: D1Database, threadId: string) =>
  db
    .prepare("SELECT * FROM threads WHERE id = ?")
    .bind(threadId)
    .first<IThreadRow>();

export const getThreadSummary = async (
  db: D1Database,
  threadId: string,
): Promise<IThreadSummary | null> => {
  const row = await getThreadById(db, threadId);
  if (!row) return null;
  const collaborators = await getThreadCollaborators(
    db,
    threadId,
    row.created_by,
  );
  return toThreadSummary(row, collaborators);
};

export const getThreadAccess = async (
  db: D1Database,
  userId: string,
  threadId: string,
): Promise<IThreadAccess | null> => {
  const thread = await getThreadById(db, threadId);
  if (!thread) return null;
  const workspace = await db
    .prepare("SELECT * FROM workspaces WHERE id = ?")
    .bind(thread.workspace_id)
    .first<IWorkspaceRow>();
  if (!workspace) return null;
  const account = await db
    .prepare("SELECT principal_user_id FROM accounts WHERE id = ?")
    .bind(workspace.account_id)
    .first<{ principal_user_id: string }>();
  if (account?.principal_user_id === userId) {
    return { thread, workspace, role: "principal" };
  }
  if (thread.kind !== "thread") return null;
  const membership = await db
    .prepare(
      "SELECT 1 AS ok FROM thread_members WHERE thread_id = ? AND user_id = ?",
    )
    .bind(threadId, userId)
    .first<{ ok: number }>();
  if (!membership) return null;
  return { thread, workspace, role: "member" };
};

type IResourceLinkRow = {
  thread_id: string;
  resource_id: string;
  access_json: string;
  added_by: string;
  kind: string;
  name: string;
  config_json: string;
  sandbox_status: string | null;
};

const parseAccess = (json: string): IThreadResourceLink["access"] => {
  try {
    const access = JSON.parse(json) as Record<string, boolean>;
    return {
      inspect: access.inspect ?? true,
      use: access.use ?? false,
      write: access.write ?? false,
    };
  } catch {
    return { inspect: true, use: false, write: false };
  }
};

const toResourceLink = (row: IResourceLinkRow): IThreadResourceLink => {
  const base: IThreadResourceLink = {
    threadId: row.thread_id,
    resourceId: row.resource_id,
    kind: row.kind as IThreadResourceLink["kind"],
    name: row.name,
    addedBy: row.added_by,
    access: parseAccess(row.access_json),
  };
  if (row.kind !== "sandbox") return base;
  let isDefault = false;
  try {
    isDefault =
      (JSON.parse(row.config_json || "{}") as { default?: boolean }).default ===
      true;
  } catch {
    isDefault = false;
  }
  return {
    ...base,
    isDefault,
    status: row.sandbox_status ?? "cold",
  };
};

export const getResourceLinks = async (
  db: D1Database,
  threadId: string,
): Promise<IThreadResourceLink[]> => {
  const rows = await db
    .prepare(
      `SELECT l.thread_id, l.resource_id, l.access_json, l.added_by,
              r.kind, r.name, r.config_json,
              c.status AS sandbox_status
       FROM thread_resource_links l
       JOIN resources r ON r.id = l.resource_id
       LEFT JOIN computers c ON c.id = r.id
       WHERE l.thread_id = ? AND r.archived_at IS NULL
       ORDER BY l.created_at ASC`,
    )
    .bind(threadId)
    .all<IResourceLinkRow>();
  return rows.results.map(toResourceLink);
};

export const MENTION_LINK_ACCESS = {
  inspect: true,
  use: false,
  write: false,
} as const;

/** Active workspace resource ids among `ids`, deduplicated in input order. */
export const filterActiveResourceIds = async (
  db: D1Database,
  workspaceId: string,
  ids: readonly string[],
): Promise<string[]> => {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];
  const placeholders = unique.map(() => "?").join(", ");
  const rows = await db
    .prepare(
      `SELECT id FROM resources
       WHERE workspace_id = ? AND archived_at IS NULL
         AND id IN (${placeholders})`,
    )
    .bind(workspaceId, ...unique)
    .all<{ id: string }>();
  const present = new Set(rows.results.map(row => row.id));
  return unique.filter(id => present.has(id));
};

/**
 * Auto-link resources mentioned in a sent message with the default
 * inspect-only access. Existing links keep their access. Returns new ids.
 */
export const linkMentionedResources = async (
  db: D1Database,
  input: {
    threadId: string;
    workspaceId: string;
    resourceIds: readonly string[];
    addedBy: string;
    now?: number;
  },
): Promise<string[]> => {
  const active = await filterActiveResourceIds(
    db,
    input.workspaceId,
    input.resourceIds,
  );
  const now = input.now ?? Date.now();
  const inserted: string[] = [];
  for (const resourceId of active) {
    const result = await db
      .prepare(
        `INSERT OR IGNORE INTO thread_resource_links
          (thread_id, resource_id, access_json, added_by, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        input.threadId,
        resourceId,
        JSON.stringify(MENTION_LINK_ACCESS),
        input.addedBy,
        now,
      )
      .run();
    if (result.meta.changes > 0) inserted.push(resourceId);
  }
  return inserted;
};

export const updateThreadSummary = async (
  db: D1Database,
  threadId: string,
  patch: {
    lastMessageAt: number;
    lastSummary: string;
    lastAuthorName: string;
  },
): Promise<IThreadSummary | null> => {
  await db
    .prepare(
      `UPDATE threads
       SET last_message_at = ?, last_summary = ?, last_author_name = ?
       WHERE id = ?`,
    )
    .bind(
      patch.lastMessageAt,
      patch.lastSummary,
      patch.lastAuthorName,
      threadId,
    )
    .run();
  return getThreadSummary(db, threadId);
};

export const updateThreadPlanMode = async (
  db: D1Database,
  threadId: string,
  planMode: boolean,
): Promise<IThreadSummary | null> => {
  await db
    .prepare("UPDATE threads SET plan_mode = ? WHERE id = ?")
    .bind(planMode ? 1 : 0, threadId)
    .run();
  return getThreadSummary(db, threadId);
};

export const updateThreadAgentStatus = async (
  db: D1Database,
  threadId: string,
  agentStatus: IThreadAgentStatus | null,
): Promise<IThreadSummary | null> => {
  await db
    .prepare("UPDATE threads SET agent_status = ? WHERE id = ?")
    .bind(agentStatus, threadId)
    .run();
  return getThreadSummary(db, threadId);
};

export const listThreadSummaries = async (
  db: D1Database,
  workspaceId: string,
  userId: string,
  isPrincipal: boolean,
  includeCos: boolean,
): Promise<IThreadSummary[]> => {
  const rows = await db
    .prepare(
      `SELECT t.* FROM threads t
       WHERE t.workspace_id = ? AND t.archived_at IS NULL
         AND (? = 1 OR t.kind = 'thread')
         AND (
           t.project_id IS NULL OR EXISTS (
             SELECT 1 FROM projects p
             WHERE p.id = t.project_id AND p.archived_at IS NULL
           )
         )
         AND (
           ? = 1 OR EXISTS (
             SELECT 1 FROM thread_members tm
             WHERE tm.thread_id = t.id AND tm.user_id = ?
           )
         )
       ORDER BY COALESCE(t.last_message_at, t.created_at) DESC`,
    )
    .bind(workspaceId, includeCos ? 1 : 0, isPrincipal ? 1 : 0, userId)
    .all<IThreadRow>();
  const summaries: IThreadSummary[] = [];
  for (const row of rows.results) {
    const collaborators = await getThreadCollaborators(
      db,
      row.id,
      row.created_by,
    );
    summaries.push(toThreadSummary(row, collaborators));
  }
  return summaries;
};
