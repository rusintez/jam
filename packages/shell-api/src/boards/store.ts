import type { IMcpActor } from "../mcp/service/core";
import {
  ensurePrincipal,
  fail,
  requireThread,
  requireWorkspace,
  ShellServiceError,
  writeAudit,
} from "../mcp/service/core";
import { linkResourceToThread } from "../mcp/service/manage-library";
import type {
  IBoardCreateInput,
  IBoardRole,
  IBoardSaveResult,
  IBoardSnapshot,
  IBoardSummary,
  IBoardThreadLink,
  IBoardVersionList,
} from "../contracts";
import { zBoardSnapshot } from "../contracts";
import { getThreadAccess } from "../db/threads";
import { getWorkspaceAccess } from "../db/workspaces";
import type { Env } from "../env";
import { notifyWorkspace } from "../workspace/notify";
import { boardRoleForGrants, parseBoardLinkGrant } from "./access";
import { boardTemplateSnapshot, emptyBoardSnapshot } from "./templates";

export type IBoardRow = {
  id: string;
  workspace_id: string;
  account_id: string;
  principal_user_id: string;
  title: string;
  owner_user_id: string;
  archived_at: number | null;
  project_id: string | null;
  thumbnail_key: string | null;
  thumbnail_rev: number | null;
  created_at: number;
  updated_at: number;
  comment_count: number;
  open_comment_count: number;
};

export type IBoardAccess = {
  board: IBoardRow;
  role: IBoardRole;
  isPrincipal: boolean;
};

const boardSelect = `
  SELECT r.id, r.workspace_id, w.account_id, a.principal_user_id, r.name AS title,
         r.owner_user_id, r.archived_at, b.project_id, b.thumbnail_key, b.thumbnail_rev,
         r.created_at, b.updated_at,
         (SELECT COUNT(*) FROM board_comment_threads c WHERE c.board_id = r.id) AS comment_count,
         (SELECT COUNT(*) FROM board_comment_threads c WHERE c.board_id = r.id AND c.resolved_at IS NULL) AS open_comment_count
  FROM resources r
  JOIN boards b ON b.resource_id = r.id
  JOIN workspaces w ON w.id = r.workspace_id
  JOIN accounts a ON a.id = w.account_id
  WHERE r.kind = 'jam_board'`;

export const boardStub = (env: Env, boardId: string) =>
  env.BOARDS.get(env.BOARDS.idFromName(`board:${boardId}`));

const linkAccessFromJson = (json: string) => {
  try {
    const value = JSON.parse(json) as {
      inspect?: unknown;
      use?: unknown;
      write?: unknown;
    };
    return {
      inspect: value.inspect !== false,
      use: value.use === true,
      write: value.write === true,
    };
  } catch {
    return { inspect: true, use: false, write: false };
  }
};

export const listBoardLinks = async (
  env: Env,
  boardId: string,
): Promise<IBoardThreadLink[]> => {
  const rows = await env.DB.prepare(
    `SELECT t.id AS thread_id, t.title, t.read_only, l.access_json
     FROM thread_resource_links l
     JOIN threads t ON t.id = l.thread_id
     WHERE l.resource_id = ? AND t.archived_at IS NULL
     ORDER BY l.created_at ASC`,
  )
    .bind(boardId)
    .all<{
      thread_id: string;
      title: string;
      read_only: number;
      access_json: string;
    }>();
  return rows.results.map(row => ({
    threadId: row.thread_id,
    title: row.title,
    readOnly: Boolean(row.read_only),
    access: linkAccessFromJson(row.access_json),
  }));
};

const toSummary = (row: IBoardRow, role: IBoardRole): IBoardSummary => ({
  id: row.id,
  workspaceId: row.workspace_id,
  ...(row.project_id ? { projectId: row.project_id } : {}),
  title: row.title,
  role,
  ...(row.thumbnail_rev ? { thumbnailRev: row.thumbnail_rev } : {}),
  updatedAt: row.updated_at,
  createdAt: row.created_at,
  commentCount: Number(row.comment_count),
  openCommentCount: Number(row.open_comment_count),
});

export const getBoardRow = async (
  env: Env,
  boardId: string,
): Promise<IBoardRow | null> =>
  env.DB.prepare(`${boardSelect} AND r.id = ?`)
    .bind(boardId)
    .first<IBoardRow>();

export const getBoardAccess = async (
  env: Env,
  userId: string,
  boardId: string,
): Promise<IBoardAccess | null> => {
  const board = await getBoardRow(env, boardId);
  if (!board || board.archived_at) return null;
  if (board.principal_user_id === userId) {
    return { board, role: "owner", isPrincipal: true };
  }
  const links = await env.DB.prepare(
    `SELECT l.access_json, t.read_only
     FROM thread_resource_links l
     JOIN threads t ON t.id = l.thread_id
     JOIN thread_members tm ON tm.thread_id = t.id AND tm.user_id = ?
     WHERE l.resource_id = ? AND t.archived_at IS NULL AND t.kind = 'thread'`,
  )
    .bind(userId, boardId)
    .all<{ access_json: string; read_only: number }>();
  const role = boardRoleForGrants(
    false,
    links.results.map(link => ({
      ...parseBoardLinkGrant(link.access_json),
      readOnly: Boolean(link.read_only),
    })),
  );
  if (!role) return null;
  return { board, role, isPrincipal: false };
};

export const requireBoardAccess = async (
  env: Env,
  userId: string,
  boardId: string,
  write = false,
): Promise<IBoardAccess> => {
  const access = await getBoardAccess(env, userId, boardId);
  if (!access) throw new ShellServiceError("Board not found or forbidden", 404);
  if (write && access.role === "viewer") {
    throw new ShellServiceError("Forbidden", 403);
  }
  return access;
};

const roleForBoard = async (
  env: Env,
  userId: string,
  board: IBoardRow,
): Promise<IBoardRole> => {
  if (board.principal_user_id === userId) return "owner";
  const links = await env.DB.prepare(
    `SELECT l.access_json, t.read_only
     FROM thread_resource_links l
     JOIN threads t ON t.id = l.thread_id
     JOIN thread_members tm ON tm.thread_id = t.id AND tm.user_id = ?
     WHERE l.resource_id = ? AND t.archived_at IS NULL AND t.kind = 'thread'`,
  )
    .bind(userId, board.id)
    .all<{ access_json: string; read_only: number }>();
  return (
    boardRoleForGrants(
      false,
      links.results.map(link => ({
        ...parseBoardLinkGrant(link.access_json),
        readOnly: Boolean(link.read_only),
      })),
    ) ?? "viewer"
  );
};

export const listBoards = async (
  env: Env,
  userId: string,
  workspaceId: string,
  threadId?: string,
): Promise<IBoardSummary[]> => {
  if (threadId) {
    const access = await getThreadAccess(env.DB, userId, threadId);
    if (!access || access.thread.workspace_id !== workspaceId) {
      fail("Forbidden", 403);
    }
    const rows = await env.DB.prepare(
      `${boardSelect} AND r.archived_at IS NULL
       AND r.id IN (SELECT resource_id FROM thread_resource_links WHERE thread_id = ?)
       ORDER BY b.updated_at DESC LIMIT 200`,
    )
      .bind(threadId)
      .all<IBoardRow>();
    return Promise.all(
      rows.results.map(async row =>
        toSummary(row, await roleForBoard(env, userId, row)),
      ),
    );
  }
  const workspace = await getWorkspaceAccess(env.DB, userId, workspaceId);
  if (!workspace) throw new ShellServiceError("Forbidden", 403);
  const rows = await env.DB.prepare(
    workspace.isPrincipal
      ? `${boardSelect} AND r.workspace_id = ? AND r.archived_at IS NULL
         ORDER BY b.updated_at DESC LIMIT 200`
      : `${boardSelect} AND r.workspace_id = ? AND r.archived_at IS NULL
         AND r.id IN (
           SELECT l.resource_id FROM thread_resource_links l
           JOIN threads t ON t.id = l.thread_id
           JOIN thread_members tm ON tm.thread_id = t.id AND tm.user_id = ?
           WHERE t.archived_at IS NULL AND t.kind = 'thread'
         )
         ORDER BY b.updated_at DESC LIMIT 200`,
  )
    .bind(...(workspace.isPrincipal ? [workspaceId] : [workspaceId, userId]))
    .all<IBoardRow>();
  return Promise.all(
    rows.results.map(async row =>
      toSummary(row, await roleForBoard(env, userId, row)),
    ),
  );
};

export const getBoardSnapshot = async (env: Env, boardId: string) => {
  const response = await boardStub(env, boardId).fetch(
    "https://board.internal/snapshot",
  );
  if (!response.ok) {
    if (response.status === 404) return { rev: 0, snapshot: null };
    fail("Could not load board", 500);
  }
  return (await response.json()) as {
    rev: number;
    snapshot: IBoardSnapshot | null;
    updatedAt?: number;
  };
};

const actorHeaders = (actor?: IMcpActor): Record<string, string> => {
  if (!actor) return {};
  return {
    "x-shell-user-id": actor.id,
    "x-shell-user-name": actor.name,
    "x-shell-user-email": actor.email,
  };
};

export const saveBoardSnapshot = async (
  env: Env,
  boardId: string,
  snapshot: IBoardSnapshot,
  role: IBoardRole,
  ifMatch?: string | number,
  actor?: IMcpActor,
) => {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-shell-role": role,
    ...actorHeaders(actor),
  };
  if (ifMatch !== undefined) headers["if-match"] = String(ifMatch);
  const response = await boardStub(env, boardId).fetch(
    "https://board.internal/snapshot",
    {
      method: "PUT",
      headers,
      body: JSON.stringify(snapshot),
    },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      (data as { error?: string } | null)?.error ?? "Could not save board";
    fail(message.includes("409") ? "Conflict (409)" : message, response.status);
  }
  return data as IBoardSaveResult;
};

export const initializeBoardSnapshot = async (
  env: Env,
  boardId: string,
  title: string,
  template?: IBoardCreateInput["template"],
  actor?: IMcpActor,
) => {
  const response = await boardStub(env, boardId).fetch(
    "https://board.internal/snapshot",
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-shell-role": "owner",
        ...actorHeaders(actor),
      },
      body: JSON.stringify(boardTemplateSnapshot(title, template)),
    },
  );
  if (!response.ok) throw new Error("Could not initialize board");
};

export const listBoardVersions = async (
  env: Env,
  boardId: string,
): Promise<IBoardVersionList> => {
  const response = await boardStub(env, boardId).fetch(
    "https://board.internal/versions",
  );
  if (!response.ok) fail("Could not load board versions", 500);
  return (await response.json()) as IBoardVersionList;
};

export const createBoardVersion = async (
  env: Env,
  boardId: string,
  actor: IMcpActor,
) => {
  const response = await boardStub(env, boardId).fetch(
    "https://board.internal/versions",
    {
      method: "POST",
      headers: actorHeaders(actor),
    },
  );
  if (!response.ok) fail("Could not save board version", 500);
  return { ok: true };
};

export const restoreBoardVersion = async (
  env: Env,
  boardId: string,
  versionId: string,
  actor: IMcpActor,
) => {
  const response = await boardStub(env, boardId).fetch(
    `https://board.internal/versions/${encodeURIComponent(versionId)}/restore`,
    {
      method: "POST",
      headers: actorHeaders(actor),
    },
  );
  const data = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  if (!response.ok) {
    fail(data?.error ?? "Could not restore board version", response.status);
  }
  return { ok: true };
};

const validateBoardLink = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  threadId: string,
) => {
  const thread = await requireThread(env, actor, threadId);
  if (
    thread.thread.workspace_id !== workspaceId ||
    thread.role !== "principal" ||
    thread.thread.read_only
  ) {
    fail("Board can only be linked to a writable principal thread", 403);
  }
};

const insertBoardRows = async (
  env: Env,
  input: {
    id: string;
    workspaceId: string;
    projectId?: string | null;
    title: string;
    ownerId: string;
    now: number;
  },
) => {
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO resources
        (id, workspace_id, kind, name, config_json, owner_user_id, created_at)
       VALUES (?, ?, 'jam_board', ?, '{}', ?, ?)`,
    ).bind(input.id, input.workspaceId, input.title, input.ownerId, input.now),
    env.DB.prepare(
      `INSERT INTO boards
        (resource_id, workspace_id, project_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).bind(
      input.id,
      input.workspaceId,
      input.projectId ?? null,
      input.now,
      input.now,
    ),
  ]);
};

const announceBoardCreated = async (
  env: Env,
  actor: IMcpActor,
  input: { id: string; workspaceId: string; title: string; createdAt: number },
) => {
  await notifyWorkspace(env, input.workspaceId, {
    type: "resource.created",
    resource: {
      id: input.id,
      workspaceId: input.workspaceId,
      kind: "jam_board",
      name: input.title,
      ownerUserId: actor.id,
      createdAt: input.createdAt,
    },
  });
};

const linkAndAuditBoard = async (
  env: Env,
  actor: IMcpActor,
  input: {
    id: string;
    workspaceId: string;
    accountId: string;
    title: string;
    createdAt: number;
    threadId?: string;
  },
) => {
  if (input.threadId) {
    await linkResourceToThread(env, actor, {
      threadId: input.threadId,
      resourceId: input.id,
      access: { write: true, use: true, inspect: true },
    });
  }
  await writeAudit(env, actor, {
    workspaceId: input.workspaceId,
    accountId: input.accountId,
    threadId: input.threadId ?? null,
    kind: "board.created",
    data: { boardId: input.id, title: input.title },
  });
  await announceBoardCreated(env, actor, {
    id: input.id,
    workspaceId: input.workspaceId,
    title: input.title,
    createdAt: input.createdAt,
  });
};

export const createBoard = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  input: IBoardCreateInput,
): Promise<IBoardSummary> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  if (input.linkThreadId) {
    await validateBoardLink(env, actor, workspaceId, input.linkThreadId);
  }
  const id = `board-${crypto.randomUUID()}`;
  const title = input.title?.trim() || "Untitled board";
  const now = Date.now();
  await insertBoardRows(env, {
    id,
    workspaceId,
    projectId: input.projectId,
    title,
    ownerId: actor.id,
    now,
  });
  try {
    await initializeBoardSnapshot(env, id, title, input.template, actor);
  } catch {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM boards WHERE resource_id = ?").bind(id),
      env.DB.prepare("DELETE FROM resources WHERE id = ?").bind(id),
    ]);
    throw new Error("Could not initialize board");
  }
  await linkAndAuditBoard(env, actor, {
    id,
    workspaceId,
    accountId: access.workspace.account_id,
    title,
    createdAt: now,
    threadId: input.linkThreadId,
  });
  const row = await getBoardRow(env, id);
  if (!row) throw new Error("Board was not created");
  return toSummary(row, "owner");
};

const syncBoardTitleSnapshot = async (
  env: Env,
  boardId: string,
  title: string,
) => {
  const current = await getBoardSnapshot(env, boardId);
  if (!current.snapshot) return;
  await saveBoardSnapshot(
    env,
    boardId,
    { ...current.snapshot, doc: { ...current.snapshot.doc, title } },
    "owner",
    current.rev,
  );
};

const announceBoardRenamed = async (
  env: Env,
  actor: IMcpActor,
  board: IBoardRow,
  title: string,
) => {
  await boardStub(env, board.id).fetch("https://board.internal/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "board.renamed", title }),
  });
  await writeAudit(env, actor, {
    workspaceId: board.workspace_id,
    accountId: board.account_id,
    kind: "board.renamed",
    data: { boardId: board.id, title },
  });
  await notifyWorkspace(env, board.workspace_id, {
    type: "resource.updated",
    resource: {
      id: board.id,
      workspaceId: board.workspace_id,
      kind: "jam_board",
      name: title,
      ownerUserId: board.owner_user_id,
      createdAt: board.created_at,
    },
  });
};

export const renameBoard = async (
  env: Env,
  actor: IMcpActor,
  boardId: string,
  title: string,
) => {
  const found = await requireBoardAccess(env, actor.id, boardId);
  if (found.role !== "owner")
    fail("Only the workspace principal can rename boards", 403);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE resources SET name = ? WHERE id = ?").bind(
      title,
      boardId,
    ),
    env.DB.prepare(
      "UPDATE boards SET updated_at = ? WHERE resource_id = ?",
    ).bind(now, boardId),
  ]);
  await syncBoardTitleSnapshot(env, boardId, title);
  await announceBoardRenamed(env, actor, found.board, title);
  const row = await getBoardRow(env, boardId);
  return toSummary(row ?? found.board, "owner");
};

export const getBoardShare = async (
  env: Env,
  actor: IMcpActor,
  boardId: string,
) => {
  const found = await requireBoardAccess(env, actor.id, boardId);
  if (found.role !== "owner") {
    fail("Only the workspace principal can manage share links", 403);
  }
  const row = await env.DB.prepare(
    "SELECT token FROM board_shares WHERE board_id = ?",
  )
    .bind(boardId)
    .first<{ token: string }>();
  return { token: row?.token ?? null };
};

export const setBoardShare = async (
  env: Env,
  actor: IMcpActor,
  boardId: string,
  enabled: boolean,
) => {
  const found = await requireBoardAccess(env, actor.id, boardId);
  if (found.role !== "owner") {
    fail("Only the workspace principal can manage share links", 403);
  }
  if (!enabled) {
    await env.DB.prepare("DELETE FROM board_shares WHERE board_id = ?")
      .bind(boardId)
      .run();
    await writeAudit(env, actor, {
      workspaceId: found.board.workspace_id,
      accountId: found.board.account_id,
      kind: "board.share_disabled",
      data: { boardId },
    });
    return { token: null };
  }
  const existing = await env.DB.prepare(
    "SELECT token FROM board_shares WHERE board_id = ?",
  )
    .bind(boardId)
    .first<{ token: string }>();
  if (existing) return { token: existing.token };
  const token = crypto.randomUUID().replaceAll("-", "");
  await env.DB.prepare(
    "INSERT INTO board_shares (board_id, token, created_by, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(boardId, token, actor.id, Date.now())
    .run();
  await writeAudit(env, actor, {
    workspaceId: found.board.workspace_id,
    accountId: found.board.account_id,
    kind: "board.share_enabled",
    data: { boardId },
  });
  return { token };
};

export const publicBoardByToken = async (env: Env, token: string) => {
  const board = await env.DB.prepare(
    `SELECT r.id, r.name AS title, r.workspace_id
     FROM board_shares s
     JOIN resources r ON r.id = s.board_id
     WHERE s.token = ? AND r.kind = 'jam_board' AND r.archived_at IS NULL`,
  )
    .bind(token)
    .first<{ id: string; title: string; workspace_id: string }>();
  if (!board) return null;
  const snapshot = await getBoardSnapshot(env, board.id);
  return { board, snapshot: snapshot.snapshot };
};

export const archiveBoard = async (
  env: Env,
  actor: IMcpActor,
  boardId: string,
) => {
  const found = await requireBoardAccess(env, actor.id, boardId);
  if (found.role !== "owner")
    fail("Only the workspace principal can archive boards", 403);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE resources SET archived_at = ? WHERE id = ?").bind(
      now,
      boardId,
    ),
    env.DB.prepare(
      "UPDATE boards SET updated_at = ? WHERE resource_id = ?",
    ).bind(now, boardId),
  ]);
  await writeAudit(env, actor, {
    workspaceId: found.board.workspace_id,
    accountId: found.board.account_id,
    kind: "board.archived",
    data: { boardId, title: found.board.title },
  });
  await notifyWorkspace(env, found.board.workspace_id, {
    type: "resource.deleted",
    resourceId: boardId,
  });
  return { archived: true, boardId };
};

const mutateBoardOnce = async (
  env: Env,
  boardId: string,
  role: IBoardRole,
  mutate: (snapshot: IBoardSnapshot) => IBoardSnapshot | void,
) => {
  const current = await getBoardSnapshot(env, boardId);
  const base: IBoardSnapshot =
    current.snapshot ?? emptyBoardSnapshot("Untitled board");
  const next = mutate(base) ?? base;
  const parsed = zBoardSnapshot.safeParse(next);
  if (!parsed.success) {
    throw new Error("Board mutation produced an invalid snapshot");
  }
  try {
    const saved = await saveBoardSnapshot(
      env,
      boardId,
      parsed.data,
      role,
      current.rev,
    );
    return { ...saved, snapshot: parsed.data };
  } catch (error) {
    if (error instanceof Error && error.message.includes("(409)")) return null;
    throw error;
  }
};

export const mutateBoardSnapshot = async (
  env: Env,
  boardId: string,
  role: IBoardRole,
  mutate: (snapshot: IBoardSnapshot) => IBoardSnapshot | void,
) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await mutateBoardOnce(env, boardId, role, mutate);
    if (result) return result;
  }
  throw new Error("Could not save board changes");
};

export { toSummary as toBoardSummary };
