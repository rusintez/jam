import type {
  ICapabilities,
  IResource,
  IThreadMessage,
  IThreadRun,
  IThreadSnapshot,
  IThreadSummary,
  IWorkspaceHome,
  IWorkspaceSummary,
} from "../../contracts";
import { capabilitiesFor, messageText } from "../../db/rows";
import { listWorkspaceAudit } from "../../audit/service";
import { getWorkspaceHome, listUserWorkspaces } from "../../db/workspaces";
import type { Env } from "../../env";
import { requireThread, requireWorkspace, type IMcpActor } from "./core";
import {
  readGoogleConnectResource,
  readMicrosoftConnectResource,
} from "../../connect/tools";

const truncate = (value: string | undefined, max = 500) => {
  if (!value) return undefined;
  return value.length <= max ? value : `${value.slice(0, max)}…`;
};

export type IWorkspaceOverview = {
  workspace: IWorkspaceSummary | IWorkspaceHome["workspace"];
  role: "principal" | "member";
  capabilities: ICapabilities;
  counts: Record<string, number>;
  projects: IWorkspaceHome["projects"];
  threads: IThreadSummary[];
  inbox: IWorkspaceHome["inbox"];
  sandboxes: IWorkspaceHome["sandboxes"];
  resources: IResource[];
  members?: Array<{
    userId: string;
    name: string;
    email: string;
    role: string;
  }>;
  pendingInvites?: Array<{
    id: string;
    kind: "email" | "link";
    email: string | null;
    threadId: string;
    threadTitle: string;
    expiresAt: number;
  }>;
};

const listMembers = async (
  env: Env,
  accountId: string,
): Promise<NonNullable<IWorkspaceOverview["members"]>> => {
  const rows = await env.DB.prepare(
    `SELECT u.id, u.name, u.email, m.role
     FROM account_members m JOIN users u ON u.id = m.user_id
     WHERE m.account_id = ? ORDER BY m.role ASC, u.name ASC`,
  )
    .bind(accountId)
    .all<{ id: string; name: string; email: string; role: string }>();
  return rows.results.map(row => ({
    userId: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
  }));
};

const listPendingInvites = async (
  env: Env,
  workspaceId: string,
): Promise<NonNullable<IWorkspaceOverview["pendingInvites"]>> => {
  const rows = await env.DB.prepare(
    `SELECT i.id, i.kind, i.email, i.thread_id, i.expires_at, t.title AS thread_title
     FROM invites i JOIN threads t ON t.id = i.thread_id
     WHERE i.workspace_id = ?
       AND ((i.kind = 'link' AND i.expires_at > ?) OR (i.kind = 'email' AND i.accepted_at IS NULL))
     ORDER BY i.expires_at ASC`,
  )
    .bind(workspaceId, Date.now())
    .all<{
      id: string;
      kind: "email" | "link";
      email: string;
      thread_id: string;
      expires_at: number;
      thread_title: string;
    }>();
  return rows.results.map(row => ({
    id: row.id,
    kind: row.kind,
    email: row.kind === "link" ? null : row.email,
    threadId: row.thread_id,
    threadTitle: row.thread_title,
    expiresAt: row.expires_at,
  }));
};

export const listWorkspaces = async (env: Env, actor: IMcpActor) =>
  listUserWorkspaces(env.DB, actor.id);

export const workspaceOverview = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): Promise<IWorkspaceOverview> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  const home = await getWorkspaceHome(env.DB, actor.id, workspaceId);
  if (!home) throw new Error("Workspace not found");
  const principal = access.role === "principal";
  const overview: IWorkspaceOverview = {
    workspace: home.workspace,
    role: home.role,
    capabilities: capabilitiesFor(access.isPrincipal),
    counts: {
      projects: home.projects.length,
      threads: home.threads.length,
      inbox: home.inbox.length,
      sandboxes: home.sandboxes.length,
      resources: (home.resources ?? []).length,
    },
    projects: home.projects,
    threads: home.threads,
    inbox: home.inbox,
    sandboxes: home.sandboxes,
    resources: home.resources ?? [],
  };
  if (principal) {
    overview.members = await listMembers(env, access.workspace.account_id);
    overview.pendingInvites = await listPendingInvites(env, workspaceId);
  }
  return overview;
};

export const listThreads = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  projectId?: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  const home = await getWorkspaceHome(env.DB, actor.id, workspaceId);
  if (!home) throw new Error("Workspace not found");
  const threads = projectId
    ? home.threads.filter(thread => thread.projectId === projectId)
    : home.threads;
  return {
    workspace: home.workspace,
    role: home.role,
    workspaceId: access.workspace.id,
    projects: home.projects,
    threads,
  };
};

const threadMessageView = (message: IThreadMessage) => ({
  authorKind: message.authorKind,
  authorName: message.authorName,
  createdAt: message.createdAt,
  text: messageText(message.parts),
  tools: message.parts
    .filter(part => part.type === "tool")
    .map(part => ({
      name: part.name,
      status: part.status,
      output: truncate(part.output, 300),
    })),
});

const runView = (run: IThreadRun) => ({
  id: run.id,
  status: run.status,
  error: run.error,
  startedAt: run.startedAt,
  finishedAt: run.finishedAt,
});

const fetchSnapshot = async (
  env: Env,
  actor: IMcpActor,
  access: Awaited<ReturnType<typeof requireThread>>,
) => {
  const stub = env.THREAD.get(
    env.THREAD.idFromName(`thread:${access.thread.id}`),
  );
  const headers = new Headers({
    "x-shell-thread-id": access.thread.id,
    "x-shell-user-id": actor.id,
    "x-shell-user-name": actor.name,
    ...(actor.picture ? { "x-shell-user-picture": actor.picture } : {}),
    "x-shell-principal": access.role === "principal" ? "true" : "false",
  });
  const response = await stub.fetch("https://thread.internal/snapshot", {
    headers,
  });
  if (!response.ok) throw new Error("Thread snapshot unavailable");
  return (await response.json()) as IThreadSnapshot;
};

export const readThread = async (
  env: Env,
  actor: IMcpActor,
  threadId: string,
  limit = 30,
) => {
  const access = await requireThread(env, actor, threadId);
  const snapshot = await fetchSnapshot(env, actor, access);
  const size = Math.min(Math.max(limit, 1), 100);
  return {
    thread: snapshot.thread,
    role: access.role,
    collaborators: snapshot.thread.collaborators,
    resourceLinks: snapshot.resourceLinks,
    runs: snapshot.runs.slice(-5).map(runView),
    messages: snapshot.messages.slice(-size).map(threadMessageView),
  };
};

export const searchThreads = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  query: string,
  limit = 10,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  const home = await getWorkspaceHome(env.DB, actor.id, workspaceId);
  if (!home) throw new Error("Workspace not found");
  const needle = query.trim().toLowerCase();
  if (!needle) return { workspaceId: access.workspace.id, results: [] };
  const results = home.threads
    .filter(thread => {
      const project = home.projects.find(item => item.id === thread.projectId);
      return [thread.title, thread.lastSummary ?? "", project?.name ?? ""]
        .join("\n")
        .toLowerCase()
        .includes(needle);
    })
    .slice(0, Math.min(Math.max(limit, 1), 50));
  return { workspaceId: access.workspace.id, results };
};

export const workspaceDigest = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  const home = await getWorkspaceHome(env.DB, actor.id, workspaceId);
  if (!home) throw new Error("Workspace not found");
  const projects = home.projects.map(project => ({
    ...project,
    threads: home.threads.filter(thread => thread.projectId === project.id),
  }));
  return {
    generatedAt: Date.now(),
    workspace: home.workspace,
    role: home.role,
    counts: {
      projects: home.projects.length,
      threads: home.threads.length,
      inbox: home.inbox.length,
      sandboxes: home.sandboxes.length,
      resources: (home.resources ?? []).length,
    },
    projects,
    unfiledThreads: home.threads.filter(thread => !thread.projectId),
    inbox: home.inbox,
    sandboxes: home.sandboxes,
    resources: home.resources ?? [],
    isPrincipal: access.role === "principal",
  };
};

export const listTeammates = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  if (access.role !== "principal") {
    throw new Error("Only the workspace principal can list teammates");
  }
  return listMembers(env, access.workspace.account_id);
};

export const listInvites = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  if (access.role !== "principal") {
    throw new Error("Only the workspace principal can list invites");
  }
  return listPendingInvites(env, workspaceId);
};

export const listLibrary = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  if (access.role !== "principal") {
    throw new Error("Only the workspace principal can access the Library");
  }
  const home = await getWorkspaceHome(env.DB, actor.id, workspaceId);
  if (!home) throw new Error("Workspace not found");
  const links = await env.DB.prepare(
    `SELECT l.resource_id, l.thread_id, t.title
     FROM thread_resource_links l JOIN threads t ON t.id = l.thread_id
     WHERE t.workspace_id = ? ORDER BY t.title ASC`,
  )
    .bind(workspaceId)
    .all<{ resource_id: string; thread_id: string; title: string }>();
  const byResource = new Map<
    string,
    Array<{ threadId: string; title: string }>
  >();
  for (const row of links.results) {
    const list = byResource.get(row.resource_id) ?? [];
    list.push({ threadId: row.thread_id, title: row.title });
    byResource.set(row.resource_id, list);
  }
  return {
    sandboxes: home.sandboxes.map(sandbox => ({
      ...sandbox,
      resourceId: sandbox.id,
      linkedThreads: byResource.get(sandbox.id) ?? [],
    })),
    resources: (home.resources ?? []).map(resource => ({
      ...resource,
      linkedThreads: byResource.get(resource.id) ?? [],
    })),
  };
};

export const listAuditEvents = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  limit = 30,
) => {
  const result = await listWorkspaceAudit(env, actor, workspaceId, { limit });
  return result.events;
};

export const readResource = async (env: Env, actor: IMcpActor, uri: string) => {
  const url = new URL(uri);
  if (url.protocol !== "shell:") throw new Error("Unsupported resource scheme");
  const parts = url.pathname.split("/").filter(Boolean);
  if (url.hostname === "thread") {
    const threadId = parts[0];
    if (!threadId) throw new Error("Missing thread id");
    return readThread(env, actor, threadId);
  }
  if (url.hostname !== "workspace") throw new Error("Unknown resource");
  const [workspaceId, leaf] = parts;
  if (!workspaceId) throw new Error("Missing workspace id");
  const readers: Record<string, () => Promise<unknown>> = {
    overview: () => workspaceOverview(env, actor, workspaceId),
    digest: () => workspaceDigest(env, actor, workspaceId),
    threads: () => listThreads(env, actor, workspaceId),
    library: () => listLibrary(env, actor, workspaceId),
    teammates: () => listTeammates(env, actor, workspaceId),
    invites: () => listInvites(env, actor, workspaceId),
    google: () => readGoogleConnectResource(env, actor, workspaceId, "google"),
    "google-drive": () =>
      readGoogleConnectResource(env, actor, workspaceId, "google-drive"),
    "google-gmail": () =>
      readGoogleConnectResource(env, actor, workspaceId, "google-gmail"),
    microsoft: () =>
      readMicrosoftConnectResource(env, actor, workspaceId, "microsoft"),
    "microsoft-calendars": () =>
      readMicrosoftConnectResource(
        env,
        actor,
        workspaceId,
        "microsoft-calendars",
      ),
    "microsoft-drive": () =>
      readMicrosoftConnectResource(env, actor, workspaceId, "microsoft-drive"),
    "microsoft-mail": () =>
      readMicrosoftConnectResource(env, actor, workspaceId, "microsoft-mail"),
  };
  const reader = readers[leaf ?? "overview"];
  if (!reader) throw new Error("Unknown workspace resource");
  return reader();
};
