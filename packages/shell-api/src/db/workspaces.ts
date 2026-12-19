import type {
  IMeResponse,
  IProject,
  IResource,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "../contracts";
import {
  capabilitiesFor,
  toInboxRow,
  toProject,
  toUser,
  toWorkspace,
  type IAccountRow,
  type IProjectRow,
  type IUserRow,
  type IWorkspaceRow,
} from "./rows";
import { loadInboxReads } from "./inbox";
import { listThreadSummaries } from "./threads";
import { listWorkspaceSandboxes } from "../sandboxes/store";

export const getUserById = async (db: D1Database, id: string) =>
  db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<IUserRow>();

export const getUserByEmail = async (db: D1Database, email: string) =>
  db
    .prepare("SELECT * FROM users WHERE email = ?")
    .bind(email)
    .first<IUserRow>();

export const listUserWorkspaces = async (
  db: D1Database,
  userId: string,
): Promise<IWorkspaceSummary[]> => {
  const rows = await db
    .prepare(
      `SELECT w.*, CASE WHEN a.principal_user_id = ? THEN 'principal' ELSE 'member' END AS role
       FROM workspaces w JOIN accounts a ON a.id = w.account_id
       WHERE a.principal_user_id = ?
          OR EXISTS (
            SELECT 1 FROM threads t JOIN thread_members tm ON tm.thread_id = t.id
            WHERE t.workspace_id = w.id AND tm.user_id = ?
          )
       ORDER BY w.created_at ASC`,
    )
    .bind(userId, userId, userId)
    .all<IWorkspaceRow & { role: "principal" | "member" }>();
  return rows.results.map(row => ({
    ...toWorkspace(row),
    role: row.role,
  }));
};

export const getAccountForUser = async (
  db: D1Database,
  userId: string,
): Promise<IAccountRow | null> => {
  const row = await db
    .prepare(
      `SELECT a.* FROM accounts a JOIN account_members m ON m.account_id = a.id
       WHERE m.user_id = ?
       ORDER BY CASE WHEN m.role = 'principal' THEN 0 ELSE 1 END, a.created_at ASC
       LIMIT 1`,
    )
    .bind(userId)
    .first<IAccountRow>();
  return row ?? null;
};

export const getMeResponse = async (
  db: D1Database,
  userId: string,
): Promise<IMeResponse | null> => {
  const user = await getUserById(db, userId);
  if (!user) return null;
  const account = await getAccountForUser(db, userId);
  const isPrincipal = Boolean(account && account.principal_user_id === userId);
  const workspaces = await listUserWorkspaces(db, userId);
  return {
    user: toUser(user),
    account: account
      ? {
          id: account.id,
          name: account.name,
          plan: account.plan,
          seatLimit: account.seat_limit,
        }
      : { id: "acc-none", name: "No account", plan: "free", seatLimit: 1 },
    isPrincipal,
    workspaces,
    capabilities: capabilitiesFor(isPrincipal),
  };
};

export const getWorkspaceAccess = async (
  db: D1Database,
  userId: string,
  workspaceId: string,
): Promise<{
  workspace: IWorkspaceRow;
  role: "principal" | "member";
  isPrincipal: boolean;
} | null> => {
  const workspace = await db
    .prepare("SELECT * FROM workspaces WHERE id = ?")
    .bind(workspaceId)
    .first<IWorkspaceRow>();
  if (!workspace) return null;
  const account = await db
    .prepare("SELECT principal_user_id FROM accounts WHERE id = ?")
    .bind(workspace.account_id)
    .first<{ principal_user_id: string }>();
  if (account?.principal_user_id === userId) {
    return { workspace, role: "principal", isPrincipal: true };
  }
  const shared = await db
    .prepare(
      `SELECT 1 AS ok FROM threads t JOIN thread_members tm ON tm.thread_id = t.id
       WHERE t.workspace_id = ? AND tm.user_id = ? AND t.kind = 'thread'
       LIMIT 1`,
    )
    .bind(workspaceId, userId)
    .first<{ ok: number }>();
  if (!shared) return null;
  return { workspace, role: "member", isPrincipal: false };
};

const listWorkspaceResources = async (
  db: D1Database,
  workspaceId: string,
): Promise<IResource[]> => {
  const rows = await db
    .prepare(
      `SELECT id, workspace_id, kind, name, owner_user_id, created_at
       FROM resources WHERE workspace_id = ? AND kind != 'sandbox'
       ORDER BY created_at ASC`,
    )
    .bind(workspaceId)
    .all<{
      id: string;
      workspace_id: string;
      kind: string;
      name: string;
      owner_user_id: string;
      created_at: number;
    }>();
  return rows.results.map(row => ({
    id: row.id,
    workspaceId: row.workspace_id,
    kind: row.kind as IResource["kind"],
    name: row.name,
    ownerUserId: row.owner_user_id,
    createdAt: row.created_at,
  }));
};

export const getWorkspaceHome = async (
  db: D1Database,
  userId: string,
  workspaceId: string,
): Promise<IWorkspaceHome | null> => {
  const access = await getWorkspaceAccess(db, userId, workspaceId);
  if (!access) return null;
  const { workspace, role, isPrincipal } = access;
  const projectRows = await db
    .prepare(
      "SELECT * FROM projects WHERE workspace_id = ? ORDER BY created_at ASC",
    )
    .bind(workspaceId)
    .all<IProjectRow>();
  const projects: IProject[] = projectRows.results.map(toProject);
  const threadsAll = await listThreadSummaries(
    db,
    workspaceId,
    userId,
    isPrincipal,
    isPrincipal,
  );
  const cos = threadsAll.find(thread => thread.kind === "cos") ?? null;
  const threads = threadsAll.filter(thread => thread.kind === "thread");
  const inbox = threads
    .map(toInboxRow)
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .toSorted((a, b) => b.lastMessageAt - a.lastMessageAt);
  return {
    workspace: toWorkspace(workspace),
    role,
    cosThreadId: isPrincipal && cos ? cos.id : null,
    projects,
    threads,
    inbox,
    inboxReadThrough: await loadInboxReads(db, userId, workspaceId, inbox),
    sandboxes: await listWorkspaceSandboxes(db, workspaceId),
    resources: await listWorkspaceResources(db, workspaceId),
  };
};
