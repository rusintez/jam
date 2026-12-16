import { Hono, type Context } from "hono";
import {
  zSchedule,
  zScheduleCreateInput,
  type ISchedule,
  type IWorkspaceSchedule,
} from "../contracts";
import { getThreadAccess } from "../db/threads";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv, Env } from "../env";

type IThreadRow = {
  id: string;
  title: string;
  kind: string;
  workspace_id: string;
  read_only: number;
};

const schedules = new Hono<AppEnv>();

const threadStub = (env: Env, threadId: string) =>
  env.THREAD.get(env.THREAD.idFromName(`thread:${threadId}`));

const requirePrincipal = async (c: Context<AppEnv>, workspaceId: string) => {
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access || access.role !== "principal") return null;
  return access;
};

const listWorkspaceThreads = async (env: Env, workspaceId: string) =>
  (
    await env.DB.prepare(
      `SELECT id, title, kind, workspace_id, read_only FROM threads
       WHERE workspace_id = ? ORDER BY created_at ASC`,
    )
      .bind(workspaceId)
      .all<IThreadRow>()
  ).results;

const internalHeaders = (
  c: Context<AppEnv>,
  threadId: string,
  extra?: Record<string, string>,
) => {
  const user = c.get("user");
  const headers = new Headers();
  headers.set("content-type", "application/json");
  headers.set("x-shell-thread-id", threadId);
  headers.set("x-shell-user-id", user.id);
  headers.set("x-shell-user-name", user.name);
  if (user.picture) headers.set("x-shell-user-picture", user.picture);
  for (const [key, value] of Object.entries(extra ?? {})) {
    headers.set(key, value);
  }
  return headers;
};

const isWorkspaceThread = async (
  env: Env,
  workspaceId: string,
  threadId: string,
) => {
  const thread = await env.DB.prepare(
    `SELECT id, title, kind, workspace_id, read_only FROM threads
     WHERE id = ? AND workspace_id = ?`,
  )
    .bind(threadId, workspaceId)
    .first<IThreadRow>();
  return thread ?? null;
};

const fetchThreadSchedules = async (env: Env, threadId: string) => {
  const response = await threadStub(env, threadId).fetch(
    new Request("https://thread/schedules", {
      headers: { "x-shell-thread-id": threadId },
    }),
  );
  if (!response.ok) return [];
  const body = (await response.json().catch(() => null)) as {
    schedules?: unknown;
  } | null;
  const parsed = zSchedule.array().safeParse(body?.schedules ?? []);
  return parsed.success ? parsed.data : [];
};

schedules.get("/workspaces/:workspaceId/schedules", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const threads = await listWorkspaceThreads(c.env, workspaceId);
  const results = await Promise.allSettled(
    threads.map(async thread => ({
      thread,
      items: await fetchThreadSchedules(c.env, thread.id),
    })),
  );
  const merged: IWorkspaceSchedule[] = [];
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const { thread, items } = result.value;
    for (const item of items as ISchedule[]) {
      merged.push({
        ...item,
        threadId: thread.id,
        threadTitle: thread.title,
        threadKind: thread.kind,
      });
    }
  }
  merged.sort((a, b) => a.nextRunAt - b.nextRunAt);
  return c.json({ schedules: merged });
});

schedules.post("/workspaces/:workspaceId/schedules", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const parsed = zScheduleCreateInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid schedule" }, 400);
  const thread = await isWorkspaceThread(
    c.env,
    workspaceId,
    parsed.data.threadId,
  );
  if (!thread) return c.json({ error: "Thread not found" }, 404);
  if (thread.read_only) return c.json({ error: "Thread is read-only" }, 403);
  const { threadId, ...input } = parsed.data;
  const response = await threadStub(c.env, threadId).fetch(
    new Request("https://thread/schedules", {
      method: "POST",
      headers: internalHeaders(c, threadId, { "x-shell-principal": "true" }),
      body: JSON.stringify(input),
    }),
  );
  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: { "content-type": "application/json" },
  });
});

schedules.delete("/workspaces/:workspaceId/schedules/:scheduleId", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requirePrincipal(c, workspaceId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const threadId = c.req.query("threadId") ?? "";
  const thread = await isWorkspaceThread(c.env, workspaceId, threadId);
  if (!thread) return c.json({ error: "Thread not found" }, 404);
  const scheduleId = encodeURIComponent(c.req.param("scheduleId"));
  const response = await threadStub(c.env, threadId).fetch(
    new Request(`https://thread/schedules/${scheduleId}`, {
      method: "DELETE",
      headers: internalHeaders(c, threadId, {
        "x-shell-principal": "true",
      }),
    }),
  );
  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: { "content-type": "application/json" },
  });
});

schedules.get("/threads/:threadId/schedules", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const response = await threadStub(c.env, access.thread.id).fetch(
    new Request("https://thread/schedules", {
      headers: { "x-shell-thread-id": access.thread.id },
    }),
  );
  const body = (await response.json().catch(() => null)) as {
    schedules?: unknown;
  } | null;
  const parsed = zSchedule.array().safeParse(body?.schedules ?? []);
  if (!parsed.success) {
    return c.json({ error: "Could not load schedules" }, 502);
  }
  return c.json({ schedules: parsed.data });
});

schedules.delete("/threads/:threadId/schedules/:scheduleId", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  if (access.thread.read_only) {
    return c.json({ error: "Thread is read-only" }, 403);
  }
  const scheduleId = encodeURIComponent(c.req.param("scheduleId"));
  const response = await threadStub(c.env, access.thread.id).fetch(
    new Request(`https://thread/schedules/${scheduleId}`, {
      method: "DELETE",
      headers: internalHeaders(c, access.thread.id, {
        "x-shell-principal": access.role === "principal" ? "true" : "false",
      }),
    }),
  );
  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: { "content-type": "application/json" },
  });
});

export { schedules };
