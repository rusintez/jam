import { Hono } from "hono";
import {
  zCreateThreadInput,
  zInviteInput,
  zSendMessageInput,
} from "../contracts";
import { createSessionForUser } from "../auth/middleware";
import {
  getUserByEmail,
  getMeResponse,
  getWorkspaceAccess,
  getWorkspaceHome,
} from "../db/workspaces";
import { getThreadAccess, getThreadSummary } from "../db/threads";
import type { AppEnv, Env } from "../env";
import { notifyWorkspace } from "../workspace/notify";
import { sessionCookie } from "../auth/session";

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

export const devSessionHandler = async (c: {
  req: { json: () => Promise<unknown> };
  env: Env;
  json: (data: unknown, status?: number) => Response;
  header: (name: string, value: string) => void;
}) => {
  if (c.env.ENVIRONMENT === "production") {
    return c.json({ error: "Not found" }, 404);
  }
  const body = (await c.req.json().catch(() => ({}))) as { email?: string };
  if (!body.email) return c.json({ error: "Email required" }, 400);
  const user = await getUserByEmail(c.env.DB, body.email);
  if (!user) return c.json({ error: "Unknown dev user" }, 404);
  const token = await createSessionForUser(c.env.DB, user.id);
  c.header("Set-Cookie", sessionCookie(token));
  return c.json({ ok: true, user: { id: user.id, email: user.email } });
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
  if (!workspace || workspace.role !== "principal") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const user = c.get("user");
  const id = newId("t");
  const createdAt = now();
  await c.env.DB.prepare(
    `INSERT INTO threads (id, workspace_id, project_id, kind, title, read_only, created_by, last_message_at, last_summary, last_author_name, created_at)
     VALUES (?, ?, ?, 'thread', ?, ?, ?, NULL, NULL, NULL, ?)`,
  )
    .bind(
      id,
      input.workspaceId,
      input.projectId ?? null,
      input.title,
      input.readOnly ? 1 : 0,
      user.id,
      createdAt,
    )
    .run();
  await c.env.DB.prepare(
    "INSERT OR IGNORE INTO thread_members (thread_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)",
  )
    .bind(id, user.id, createdAt)
    .run();
  const summary = await getThreadSummary(c.env.DB, id);
  if (summary)
    await notifyWorkspace(c.env, input.workspaceId, {
      type: "thread.updated",
      thread: summary,
    });
  return c.json(summary, 201);
});

shell.post("/threads/:threadId/members/invite", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  if (access.role !== "principal" || access.thread.kind !== "thread") {
    return c.json({ error: "Forbidden" }, 403);
  }
  if (access.thread.read_only)
    return c.json({ error: "Thread is read-only" }, 403);
  const parsed = zInviteInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid invite" }, 400);
  const inviteId = newId("inv");
  const expiresAt = now() + 7 * 24 * 60 * 60 * 1000;
  const tokenHash = crypto.randomUUID().replaceAll("-", "");
  await c.env.DB.prepare(
    `INSERT INTO invites (id, account_id, workspace_id, thread_id, email, role, token_hash, invited_by, expires_at, accepted_at)
     VALUES (?, ?, ?, ?, ?, 'member', ?, ?, ?, NULL)`,
  )
    .bind(
      inviteId,
      access.workspace.account_id,
      access.thread.workspace_id,
      access.thread.id,
      parsed.data.email,
      tokenHash,
      c.get("userId"),
      expiresAt,
    )
    .run();
  return c.json(
    {
      id: inviteId,
      threadId: access.thread.id,
      email: parsed.data.email,
      status: "pending" as const,
      expiresAt,
    },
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
