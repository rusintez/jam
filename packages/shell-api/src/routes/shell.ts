import { Hono } from "hono";
import {
  zCreateSandboxInput,
  zAddThreadMemberInput,
  zCreateThreadInput,
  zInviteInput,
  zLinkSandboxInput,
  zSendMessageInput,
} from "../contracts";
import {
  getMeResponse,
  getWorkspaceAccess,
  getWorkspaceHome,
} from "../db/workspaces";
import { getThreadAccess, getThreadSummary } from "../db/threads";
import type { AppEnv, Env } from "../env";
import { notifyWorkspace } from "../workspace/notify";
import {
  createSandboxRecord,
  deleteSandboxRecord,
  linkSandboxToThread,
  listWorkspaceSandboxRows,
  toSandboxSummary,
  updateSandboxStatus,
} from "../sandboxes/store";
import { ensureSandbox } from "../sandboxes/client";
import { createSessionToken, hashToken } from "../auth/session";
import { addThreadMember } from "../mcp/service/manage-access";
import { ShellServiceError } from "../mcp/service/core";

const shell = new Hono<AppEnv>();
const now = () => Date.now();
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

const safeForwardHeaders = (
  request: Request,
  user: NonNullable<AppEnv["Variables"]["user"]>,
  extras: Record<string, string>,
) => {
  const headers = new Headers(request.headers);
  for (const key of Array.from(headers.keys())) {
    if (key.toLowerCase().startsWith("x-shell-")) headers.delete(key);
  }
  headers.set("x-shell-user-id", user.id);
  headers.set("x-shell-user-name", user.name);
  if (user.picture) headers.set("x-shell-user-picture", user.picture);
  for (const [key, value] of Object.entries(extras)) {
    headers.set(key, value);
  }
  return headers;
};

shell.get("/me", async c => {
  const me = await getMeResponse(c.env.DB, c.get("userId"));
  if (!me) return c.json({ error: "Not found" }, 404);
  return c.json(me);
});

shell.get("/workspaces/:workspaceId/home", async c => {
  const home = await getWorkspaceHome(
    c.env.DB,
    c.get("userId"),
    c.req.param("workspaceId"),
  );
  if (!home) return c.json({ error: "Forbidden" }, 403);
  return c.json(home);
});

const threadStub = (env: Env, threadId: string) =>
  env.THREAD.get(env.THREAD.idFromName(`thread:${threadId}`));

shell.get("/threads/:threadId/snapshot", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const headers = safeForwardHeaders(c.req.raw, c.get("user"), {
    "x-shell-thread-id": access.thread.id,
    "x-shell-principal": access.role === "principal" ? "true" : "false",
  });
  const forwarded = new Request(c.req.url, { headers });
  const response = await threadStub(c.env, access.thread.id).fetch(forwarded);
  return new Response(response.body, {
    status: response.status,
    headers: response.headers,
  });
});

shell.post("/threads/:threadId/messages", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  if (access.thread.read_only)
    return c.json({ error: "Thread is read-only" }, 403);
  if (access.thread.kind === "cos" && access.role !== "principal") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const parsed = zSendMessageInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid message" }, 400);
  const headers = safeForwardHeaders(c.req.raw, c.get("user"), {
    "x-shell-thread-id": access.thread.id,
    "x-shell-principal": access.role === "principal" ? "true" : "false",
    "content-type": "application/json",
  });
  const forwarded = new Request(c.req.url, {
    method: "POST",
    headers,
    body: JSON.stringify(parsed.data),
  });
  const response = await threadStub(c.env, access.thread.id).fetch(forwarded);
  return new Response(response.body, {
    status: response.status,
    headers: response.headers,
  });
});

shell.post("/threads/:threadId/runs/:runId/cancel", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const headers = safeForwardHeaders(c.req.raw, c.get("user"), {
    "x-shell-thread-id": access.thread.id,
    "x-shell-principal": access.role === "principal" ? "true" : "false",
    "content-type": "application/json",
  });
  const forwarded = new Request(c.req.url, {
    method: "POST",
    headers,
    body: JSON.stringify({ runId: c.req.param("runId") }),
  });
  const response = await threadStub(c.env, access.thread.id).fetch(forwarded);
  return new Response(response.body, {
    status: response.status,
    headers: response.headers,
  });
});

const chooseSandboxIds = (
  sandboxes: Awaited<ReturnType<typeof listWorkspaceSandboxRows>>,
  requested?: string[],
) => {
  const ids = new Set(sandboxes.map(row => row.id));
  if (requested) return requested.every(id => ids.has(id)) ? requested : null;
  const fallback = sandboxes.find(row => row.isDefault) ?? sandboxes[0];
  return fallback ? [fallback.id] : [];
};

const insertThread = async (
  db: D1Database,
  input: {
    workspaceId: string;
    projectId?: string | null;
    title: string;
    readOnly?: boolean;
  },
  userId: string,
  sandboxIds: string[],
) => {
  const id = newId("t");
  const createdAt = now();
  await db
    .prepare(
      `INSERT INTO threads (id, workspace_id, project_id, kind, title, read_only, created_by, last_message_at, last_summary, last_author_name, created_at)
       VALUES (?, ?, ?, 'thread', ?, ?, ?, NULL, NULL, NULL, ?)`,
    )
    .bind(
      id,
      input.workspaceId,
      input.projectId ?? null,
      input.title,
      input.readOnly ? 1 : 0,
      userId,
      createdAt,
    )
    .run();
  await db
    .prepare(
      "INSERT OR IGNORE INTO thread_members (thread_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)",
    )
    .bind(id, userId, createdAt)
    .run();
  for (const sandboxId of sandboxIds) {
    await linkSandboxToThread(db, id, sandboxId, userId);
  }
  return id;
};

shell.post("/threads", async c => {
  const parsed = zCreateThreadInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid thread" }, 400);
  const input = parsed.data;
  const workspace = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    input.workspaceId,
  );
  if (!workspace || workspace.role !== "principal")
    return c.json({ error: "Forbidden" }, 403);
  const sandboxes = await listWorkspaceSandboxRows(c.env.DB, input.workspaceId);
  const sandboxIds = chooseSandboxIds(sandboxes, input.sandboxIds);
  if (!sandboxIds) return c.json({ error: "Unknown sandbox" }, 400);
  const id = await insertThread(c.env.DB, input, c.get("userId"), sandboxIds);
  const summary = await getThreadSummary(c.env.DB, id);
  if (summary)
    await notifyWorkspace(c.env, input.workspaceId, {
      type: "thread.updated",
      thread: summary,
    });
  return c.json(summary, 201);
});

shell.post("/workspaces/:workspaceId/sandboxes", async c => {
  const workspace = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("workspaceId"),
  );
  if (!workspace || workspace.role !== "principal") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const parsed = zCreateSandboxInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid sandbox" }, 400);
  const existing = await listWorkspaceSandboxRows(
    c.env.DB,
    workspace.workspace.id,
  );
  if (
    existing.some(
      row => row.name.toLowerCase() === parsed.data.name.toLowerCase(),
    )
  ) {
    return c.json({ error: "A sandbox with that name already exists" }, 409);
  }
  const row = await createSandboxRecord(c.env.DB, {
    workspaceId: workspace.workspace.id,
    ownerUserId: c.get("userId"),
    name: parsed.data.name,
    isDefault: existing.length === 0,
  });
  try {
    const info = await ensureSandbox(c.env, workspace.workspace.id, row.id);
    await updateSandboxStatus(c.env.DB, row.id, info.status || "cold");
    await notifyWorkspace(c.env, workspace.workspace.id, {
      type: "workspace.refresh",
    });
    return c.json(
      toSandboxSummary({ ...row, status: info.status || "cold" }),
      201,
    );
  } catch (error) {
    console.error("sandbox provisioning failed", error);
    await deleteSandboxRecord(c.env.DB, row.id).catch(() => undefined);
    return c.json({ error: "Could not provision sandbox" }, 502);
  }
});

shell.post("/threads/:threadId/sandboxes", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access || access.role !== "principal") {
    return c.json({ error: "Forbidden" }, 403);
  }
  if (access.thread.kind !== "thread" || access.thread.read_only) {
    return c.json({ error: "Thread is read-only" }, 403);
  }
  const parsed = zLinkSandboxInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid sandbox" }, 400);
  const sandboxes = await listWorkspaceSandboxRows(
    c.env.DB,
    access.thread.workspace_id,
  );
  if (!sandboxes.some(row => row.id === parsed.data.sandboxId)) {
    return c.json({ error: "Unknown sandbox" }, 400);
  }
  await linkSandboxToThread(
    c.env.DB,
    access.thread.id,
    parsed.data.sandboxId,
    c.get("userId"),
  );
  return c.json({ ok: true });
});

const inviteOrigin = (env: Env) =>
  (
    env.AUTH_ORIGIN ??
    env.SHELL_APP_ORIGIN?.split(",")[0]?.trim() ??
    "http://localhost:5175"
  ).replace(/\/+$/, "");

const createInvite = async (
  env: Env,
  access: NonNullable<Awaited<ReturnType<typeof getThreadAccess>>>,
  input: { email: string | null; invitingUserId: string },
) => {
  const inviteId = newId("inv");
  const expiresAt = now() + 7 * 24 * 60 * 60 * 1000;
  const token = createSessionToken();
  const kind = input.email ? "email" : "link";
  await env.DB.prepare(
    `INSERT INTO invites (id, account_id, workspace_id, thread_id, email, role, token_hash, invited_by, expires_at, accepted_at, kind)
     VALUES (?, ?, ?, ?, ?, 'member', ?, ?, ?, NULL, ?)`,
  )
    .bind(
      inviteId,
      access.workspace.account_id,
      access.thread.workspace_id,
      access.thread.id,
      input.email ?? "",
      await hashToken(token),
      input.invitingUserId,
      expiresAt,
      kind,
    )
    .run();
  return {
    id: inviteId,
    threadId: access.thread.id,
    kind,
    email: input.email,
    status: "pending" as const,
    expiresAt,
    acceptUrl: `${inviteOrigin(env)}/invite/${token}`,
  };
};

shell.post("/threads/:threadId/members", async c => {
  const parsed = zAddThreadMemberInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid member" }, 400);
  try {
    const result = await addThreadMember(
      c.env,
      c.get("user"),
      c.req.param("threadId"),
      parsed.data.userId,
    );
    return c.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ShellServiceError) {
      return c.json({ error: error.message }, error.status as 400 | 403);
    }
    return c.json(
      {
        error: error instanceof Error ? error.message : "Could not add member",
      },
      400,
    );
  }
});

shell.post("/threads/:threadId/members/invite", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (
    !access ||
    access.role !== "principal" ||
    access.thread.kind !== "thread" ||
    access.thread.read_only
  ) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const parsed = zInviteInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid invite" }, 400);
  return c.json(
    await createInvite(c.env, access, {
      email: parsed.data.email ?? null,
      invitingUserId: c.get("userId"),
    }),
    201,
  );
});

shell.get("/workspaces/:workspaceId/ws", async c => {
  const workspace = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("workspaceId"),
  );
  if (!workspace) return c.json({ error: "Forbidden" }, 403);
  const headers = safeForwardHeaders(c.req.raw, c.get("user"), {
    "x-shell-workspace-id": workspace.workspace.id,
  });
  const stub = c.env.WORKSPACE.get(
    c.env.WORKSPACE.idFromName(`workspace:${workspace.workspace.id}`),
  );
  return stub.fetch(new Request(c.req.raw, { headers }));
});

shell.get("/threads/:threadId/ws", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const headers = safeForwardHeaders(c.req.raw, c.get("user"), {
    "x-shell-thread-id": access.thread.id,
    "x-shell-principal": access.role === "principal" ? "true" : "false",
  });
  return threadStub(c.env, access.thread.id).fetch(
    new Request(c.req.raw, { headers }),
  );
});

export { shell };
