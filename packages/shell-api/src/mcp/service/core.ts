import type { IUserRow } from "../../db/rows";
import type { Env } from "../../env";
import { getThreadAccess } from "../../db/threads";
import { getWorkspaceAccess, getUserById } from "../../db/workspaces";

export type IMcpActor = IUserRow;

export class ShellServiceError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ShellServiceError";
    this.status = status;
  }
}

export const fail = (message: string, status = 400): never => {
  throw new ShellServiceError(message, status);
};

export const requireActor = async (env: Env, userId: string) => {
  const user = await getUserById(env.DB, userId);
  if (!user) fail("User not found", 401);
  return user;
};

export type IWorkspaceAccess = NonNullable<
  Awaited<ReturnType<typeof getWorkspaceAccess>>
>;

export const requireWorkspace = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): Promise<IWorkspaceAccess> => {
  if (!workspaceId) fail("workspaceId is required");
  const access = await getWorkspaceAccess(env.DB, actor.id, workspaceId);
  if (!access)
    throw new ShellServiceError("Workspace not found or forbidden", 403);
  return access;
};

export const ensurePrincipal = (access: IWorkspaceAccess) => {
  if (access.role !== "principal") {
    fail("Only the workspace principal can perform this action", 403);
  }
};

export type IThreadAccess = NonNullable<
  Awaited<ReturnType<typeof getThreadAccess>>
>;

export const requireThread = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
): Promise<IThreadAccess> => {
  if (!threadId) fail("threadId is required");
  const access = await getThreadAccess(env.DB, actor.id, threadId);
  if (!access)
    throw new ShellServiceError("Thread not found or forbidden", 403);
  return access;
};

export const ensureThreadPrincipal = (access: IThreadAccess) => {
  if (access.role !== "principal") {
    fail("Only the workspace principal can perform this action", 403);
  }
};

export const authOrigin = (env: Env) =>
  (
    env.AUTH_ORIGIN ??
    env.SHELL_APP_ORIGIN?.split(",")[0]?.trim() ??
    "http://localhost:5175"
  ).replace(/\/+$/, "");

export const writeAudit = async (
  env: Env,
  actor: IMcpActor,
  input: {
    workspaceId?: string;
    accountId?: string | null;
    threadId?: string | null;
    kind: string;
    data?: Record<string, unknown>;
  },
) => {
  await env.DB.prepare(
    `INSERT INTO audit_events
      (id, account_id, workspace_id, thread_id, actor_user_id, kind, data_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      `aud-${crypto.randomUUID()}`,
      input.accountId ?? null,
      input.workspaceId ?? null,
      input.threadId ?? null,
      actor.id,
      input.kind,
      JSON.stringify(input.data ?? {}),
      Date.now(),
    )
    .run();
};
