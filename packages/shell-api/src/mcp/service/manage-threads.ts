import type {
  IModelId,
  IThinkingLevel,
  IThreadMode,
  IThreadSummary,
} from "../../contracts";
import { thinkingLevelsFor } from "../../model-settings";
import type { AppEnv } from "../../env";
import type { Env } from "../../env";
import { getThreadSummary } from "../../db/threads";
import {
  linkSandboxToThread,
  listWorkspaceSandboxRows,
} from "../../sandboxes/store";
import { notifyWorkspace } from "../../workspace/notify";
import {
  ensurePrincipal,
  ensureThreadPrincipal,
  requireThread,
  requireWorkspace,
  writeAudit,
  type IMcpActor,
} from "./core";

export type ICreateThreadServiceInput = {
  workspaceId: string;
  title: string;
  projectId?: string | null;
  readOnly?: boolean;
  sandboxIds?: string[];
};

const chooseSandboxIds = async (
  env: Env,
  workspaceId: string,
  requested?: string[],
) => {
  const rows = await listWorkspaceSandboxRows(env.DB, workspaceId);
  const ids = new Set(rows.map(row => row.id));
  if (requested) {
    if (!requested.every(id => ids.has(id))) throw new Error("Unknown sandbox");
    return requested;
  }
  const fallback = rows.find(row => row.isDefault) ?? rows[0];
  return fallback ? [fallback.id] : [];
};

const requireProject = async (
  env: Env,
  workspaceId: string,
  projectId: string | null | undefined,
) => {
  if (!projectId) return null;
  const project = await env.DB.prepare(
    "SELECT id FROM projects WHERE id = ? AND workspace_id = ?",
  )
    .bind(projectId, workspaceId)
    .first();
  if (!project) throw new Error("Project not found in workspace");
  return projectId;
};

const insertThreadRows = async (
  env: Env,
  actor: IMcpActor,
  input: ICreateThreadServiceInput,
  sandboxIds: string[],
) => {
  const id = `t-${crypto.randomUUID()}`;
  const createdAt = Date.now();
  await env.DB.prepare(
    `INSERT INTO threads (id, workspace_id, project_id, kind, title, read_only, created_by, created_at)
     VALUES (?, ?, ?, 'thread', ?, ?, ?, ?)`,
  )
    .bind(
      id,
      input.workspaceId,
      input.projectId ?? null,
      input.title.trim(),
      input.readOnly ? 1 : 0,
      actor.id,
      createdAt,
    )
    .run();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO thread_members (thread_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)",
  )
    .bind(id, actor.id, createdAt)
    .run();
  for (const sandboxId of sandboxIds) {
    await linkSandboxToThread(env.DB, id, sandboxId, actor.id);
  }
  return id;
};

export const createThread = async (
  env: Env,
  actor: IMcpActor,
  input: ICreateThreadServiceInput,
): Promise<IThreadSummary> => {
  const access = await requireWorkspace(env, actor, input.workspaceId);
  ensurePrincipal(access);
  const title = input.title.trim();
  if (!title) throw new Error("Thread title is required");
  const projectId = await requireProject(
    env,
    input.workspaceId,
    input.projectId,
  );
  const sandboxIds = await chooseSandboxIds(
    env,
    input.workspaceId,
    input.sandboxIds,
  );
  const id = await insertThreadRows(
    env,
    actor,
    { ...input, title, projectId },
    sandboxIds,
  );
  const summary = await getThreadSummary(env.DB, id);
  if (!summary) throw new Error("Could not create thread");
  await notifyWorkspace(env, input.workspaceId, {
    type: "thread.updated",
    thread: summary,
  });
  await writeAudit(env, actor, {
    workspaceId: input.workspaceId,
    accountId: access.workspace.account_id,
    threadId: id,
    kind: "thread.created",
    data: { title, projectId, sandboxIds },
  });
  return summary;
};

export type IUpdateThreadServiceInput = {
  threadId: string;
  title?: string;
  projectId?: string | null;
  readOnly?: boolean;
};

export const updateThread = async (
  env: Env,
  actor: IMcpActor,
  input: IUpdateThreadServiceInput,
) => {
  const access = await requireThread(env, actor, input.threadId);
  ensureThreadPrincipal(access);
  if (access.thread.kind !== "thread") {
    throw new Error("The CoS thread cannot be edited");
  }
  const workspaceId = access.thread.workspace_id;
  const title =
    input.title === undefined ? access.thread.title : input.title.trim();
  if (!title) throw new Error("Thread title is required");
  const projectId =
    input.projectId === undefined
      ? access.thread.project_id
      : await requireProject(env, workspaceId, input.projectId);
  const readOnly =
    input.readOnly === undefined ? access.thread.read_only : input.readOnly;
  await env.DB.prepare(
    "UPDATE threads SET title = ?, project_id = ?, read_only = ? WHERE id = ?",
  )
    .bind(title, projectId, readOnly ? 1 : 0, input.threadId)
    .run();
  const summary = await getThreadSummary(env.DB, input.threadId);
  if (!summary) throw new Error("Thread not found");
  await notifyWorkspace(env, workspaceId, {
    type: "thread.updated",
    thread: summary,
  });
  await writeAudit(env, actor, {
    workspaceId,
    accountId: access.workspace.account_id,
    threadId: input.threadId,
    kind: "thread.updated",
    data: { title, projectId, readOnly },
  });
  return summary;
};

export const setThreadModel = async (
  env: Env,
  actor: IMcpActor,
  input: {
    threadId: string;
    modelId: IModelId;
    thinkingLevel: IThinkingLevel;
  },
): Promise<IThreadSummary> => {
  const access = await requireThread(env, actor, input.threadId);
  ensureThreadPrincipal(access);
  if (!thinkingLevelsFor(input.modelId).includes(input.thinkingLevel)) {
    throw new Error("DeepSeek V4 Pro supports high or max thinking level");
  }
  await env.DB.prepare(
    "UPDATE threads SET model_id = ?, thinking_level = ? WHERE id = ?",
  )
    .bind(input.modelId, input.thinkingLevel, input.threadId)
    .run();
  const summary = await getThreadSummary(env.DB, input.threadId);
  if (!summary) throw new Error("Thread not found");
  await notifyWorkspace(env, access.thread.workspace_id, {
    type: "thread.updated",
    thread: summary,
  });
  await writeAudit(env, actor, {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId: input.threadId,
    kind: "thread.model_updated",
    data: {
      modelId: input.modelId,
      thinkingLevel: input.thinkingLevel,
    },
  });
  return summary;
};

export const setThreadMode = async (
  env: Env,
  actor: IMcpActor,
  input: { threadId: string; mode: IThreadMode },
): Promise<IThreadSummary> => {
  const access = await requireThread(env, actor, input.threadId);
  ensureThreadPrincipal(access);
  await env.DB.prepare("UPDATE threads SET plan_mode = ? WHERE id = ?")
    .bind(input.mode === "plan" ? 1 : 0, input.threadId)
    .run();
  const summary = await getThreadSummary(env.DB, input.threadId);
  if (!summary) throw new Error("Thread not found");
  await notifyWorkspace(env, access.thread.workspace_id, {
    type: "thread.updated",
    thread: summary,
  });
  await writeAudit(env, actor, {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId: input.threadId,
    kind: "thread.mode_updated",
    data: { mode: input.mode },
  });
  return summary;
};

export const deleteThread = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
) => {
  const access = await requireThread(env, actor, threadId);
  ensureThreadPrincipal(access);
  if (access.thread.kind !== "thread") {
    throw new Error("The CoS thread cannot be deleted");
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM invites WHERE thread_id = ?").bind(threadId),
    env.DB.prepare(
      "DELETE FROM thread_resource_links WHERE thread_id = ?",
    ).bind(threadId),
    env.DB.prepare("DELETE FROM thread_members WHERE thread_id = ?").bind(
      threadId,
    ),
    env.DB.prepare("DELETE FROM thread_plans WHERE thread_id = ?").bind(
      threadId,
    ),
    env.DB.prepare("DELETE FROM threads WHERE id = ?").bind(threadId),
  ]);
  await notifyWorkspace(env, access.thread.workspace_id, {
    type: "thread.deleted",
    threadId,
  });
  await writeAudit(env, actor, {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId,
    kind: "thread.deleted",
    data: { title: access.thread.title },
  });
  return { deleted: true, threadId };
};

const threadStub = (env: Env, threadId: string) =>
  env.THREAD.get(env.THREAD.idFromName(`thread:${threadId}`));

const requireMessageThread = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
) => {
  const access = await requireThread(env, actor, threadId);
  if (access.thread.read_only) throw new Error("Thread is read-only");
  if (access.thread.kind === "cos" && access.role !== "principal") {
    throw new Error("Forbidden");
  }
  return access;
};

const postThreadMessage = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
  text: string,
  principal: boolean,
) => {
  const headers = new Headers({
    "content-type": "application/json",
    "x-shell-thread-id": threadId,
    "x-shell-user-id": actor.id,
    "x-shell-user-name": actor.name,
    ...(actor.picture ? { "x-shell-user-picture": actor.picture } : {}),
    "x-shell-principal": principal ? "true" : "false",
  });
  const response = await threadStub(env, threadId).fetch(
    "https://thread.internal/messages",
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        clientMutationId: `mcp-${crypto.randomUUID()}`,
        parts: [{ type: "text", text }],
      }),
    },
  );
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(detail?.error ?? "Could not send message");
  }
  return response.json() as Promise<Record<string, unknown>>;
};

export const sendThreadMessage = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
  text: string,
) => {
  const access = await requireMessageThread(env, actor, threadId);
  const clean = text.trim();
  if (!clean) throw new Error("Message text is required");
  const result = await postThreadMessage(
    env,
    actor,
    threadId,
    clean,
    access.role === "principal",
  );
  await writeAudit(env, actor, {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId,
    kind: "thread.message_sent",
    data: { text: clean.slice(0, 500) },
  });
  return result;
};

export const unusedAppEnvRef = undefined as unknown as AppEnv;
