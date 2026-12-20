import { Hono, type Context } from "hono";
import {
  zApprovalDecisionInput,
  zCreateSandboxInput,
  zAddThreadMemberInput,
  zCreateThreadInput,
  zInviteInput,
  zLinkSandboxInput,
  zSendMessageInput,
  zThreadModelInput,
  zThreadModeInput,
  zTimestamp,
  zUpdateThreadInput,
} from "../contracts";
import {
  getAccountForUser,
  getMeResponse,
  getWorkspaceAccess,
  getWorkspaceHome,
} from "../db/workspaces";
import { recordInboxRead } from "../db/inbox";
import { getThreadAccess } from "../db/threads";
import type { AppEnv, Env } from "../env";
import { notifyWorkspace } from "../workspace/notify";
import {
  createSandboxRecord,
  deleteSandboxRecord,
  listWorkspaceSandboxRows,
  toSandboxSummary,
  updateSandboxStatus,
} from "../sandboxes/store";
import { ensureSandbox } from "../sandboxes/client";
import {
  addThreadMember,
  createInvite,
  removeThreadMember,
  revokeInvite,
} from "../mcp/service/manage-access";
import { linkResourceToThread } from "../mcp/service/manage-library";
import {
  archiveThread,
  createThread,
  setThreadModel,
  setThreadMode,
  updateThread,
} from "../mcp/service/manage-threads";
import {
  currentSessionId,
  listUserSessions,
  revokeOtherSessions,
  revokeUserSession,
} from "../auth/sessions";
import { ShellServiceError } from "../mcp/service/core";

const shell = new Hono<AppEnv>();

const failService = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    const status =
      error.status === 401 ||
      error.status === 403 ||
      error.status === 404 ||
      error.status === 409
        ? error.status
        : 400;
    return c.json({ error: error.message }, status);
  }
  if (error instanceof Error) return c.json({ error: error.message }, 400);
  throw error;
};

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

shell.post("/threads/:threadId/read", async c => {
  const userId = c.get("userId");
  const access = await getThreadAccess(
    c.env.DB,
    userId,
    c.req.param("threadId"),
  );
  if (access?.thread.kind !== "thread")
    return c.json({ error: "Forbidden" }, 403);
  const body = await c.req.json().catch(() => null);
  const timestamp = zTimestamp.safeParse(body?.readThrough);
  if (!timestamp.success)
    return c.json({ error: "Invalid read timestamp" }, 400);
  await recordInboxRead(
    c.env.DB,
    userId,
    access.thread.id,
    Math.min(timestamp.data, Date.now()),
  );
  return c.json({ ok: true });
});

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

shell.get("/threads/:threadId/suggestions", async c => {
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

shell.get("/threads/:threadId/messages", async c => {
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
  try {
    const summary = await createThread(c.env, c.get("user"), parsed.data);
    return c.json(summary, 201);
  } catch (error) {
    return failService(c, error);
  }
});

shell.patch("/threads/:threadId", async c => {
  const parsed = zUpdateThreadInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid thread" }, 400);
  try {
    return c.json(
      await updateThread(c.env, c.get("user"), {
        threadId: c.req.param("threadId"),
        ...parsed.data,
      }),
    );
  } catch (error) {
    return failService(c, error);
  }
});

shell.patch("/threads/:threadId/model", async c => {
  const parsed = zThreadModelInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid model" }, 400);
  try {
    return c.json(
      await setThreadModel(c.env, c.get("user"), {
        threadId: c.req.param("threadId") ?? "",
        ...parsed.data,
      }),
    );
  } catch (error) {
    return failService(c, error);
  }
});

shell.patch("/threads/:threadId/mode", async c => {
  const parsed = zThreadModeInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid thread mode" }, 400);
  try {
    return c.json(
      await setThreadMode(c.env, c.get("user"), {
        threadId: c.req.param("threadId") ?? "",
        ...parsed.data,
      }),
    );
  } catch (error) {
    return failService(c, error);
  }
});

shell.post("/threads/:threadId/archive", async c => {
  try {
    return c.json(
      await archiveThread(c.env, c.get("user"), c.req.param("threadId")),
    );
  } catch (error) {
    return failService(c, error);
  }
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
  try {
    await linkResourceToThread(c.env, c.get("user"), {
      threadId: access.thread.id,
      resourceId: parsed.data.sandboxId,
    });
    return c.json({ ok: true });
  } catch (error) {
    return failService(c, error);
  }
});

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

shell.delete("/threads/:threadId/members/:userId", async c => {
  try {
    return c.json(
      await removeThreadMember(
        c.env,
        c.get("user"),
        c.req.param("threadId") ?? "",
        c.req.param("userId") ?? "",
      ),
    );
  } catch (error) {
    return failService(c, error);
  }
});

shell.post("/threads/:threadId/members/invite", async c => {
  const parsed = zInviteInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid invite" }, 400);
  try {
    return c.json(
      await createInvite(
        c.env,
        c.get("user"),
        c.req.param("threadId"),
        parsed.data.email ?? null,
      ),
      201,
    );
  } catch (error) {
    return failService(c, error);
  }
});

shell.post("/threads/:threadId/approvals/:approvalId", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  if (access.role !== "principal") {
    return c.json({ error: "Only the principal can resolve approvals" }, 403);
  }
  const parsed = zApprovalDecisionInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) {
    return c.json({ error: "Invalid approval decision" }, 400);
  }
  const approvalId = c.req.param("approvalId") ?? "";
  const headers = safeForwardHeaders(c.req.raw, c.get("user"), {
    "x-shell-thread-id": access.thread.id,
    "x-shell-principal": "true",
  });
  headers.set("content-type", "application/json");
  return threadStub(c.env, access.thread.id).fetch(
    new Request(
      `https://thread.internal/approvals/${encodeURIComponent(approvalId)}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(parsed.data),
      },
    ),
  );
});

shell.delete("/invites/:inviteId", async c => {
  try {
    return c.json(
      await revokeInvite(c.env, c.get("user"), c.req.param("inviteId") ?? ""),
    );
  } catch (error) {
    return failService(c, error);
  }
});

shell.get("/sessions", async c => {
  const currentId = await currentSessionId(c.req.header("cookie"));
  return c.json({
    sessions: await listUserSessions(c.env.DB, c.get("userId"), currentId),
  });
});

shell.post("/sessions/revoke-others", async c => {
  const currentId = await currentSessionId(c.req.header("cookie"));
  if (!currentId) {
    return c.json({ error: "Current session not found" }, 400);
  }
  return c.json({
    ok: true,
    revoked: await revokeOtherSessions(c.env.DB, c.get("userId"), currentId),
  });
});

shell.delete("/sessions/:sessionId", async c => {
  const sessionId = c.req.param("sessionId") ?? "";
  const currentId = await currentSessionId(c.req.header("cookie"));
  if (sessionId === currentId) {
    return c.json({ error: "Use Sign out to end this session" }, 400);
  }
  const revoked = await revokeUserSession(c.env.DB, c.get("userId"), sessionId);
  if (!revoked) return c.json({ error: "Session not found" }, 404);
  return c.json({ ok: true, revoked: true });
});

shell.get("/account/ws", async c => {
  const account = await getAccountForUser(c.env.DB, c.get("userId"));
  if (!account) return c.json({ error: "Not found" }, 404);
  const headers = safeForwardHeaders(c.req.raw, c.get("user"), {});
  const stub = c.env.WORKSPACE.get(
    c.env.WORKSPACE.idFromName(`account:${account.id}`),
  );
  return stub.fetch(new Request(c.req.raw, { headers }));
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

shell.get("/threads/:threadId/ui-bridge/ws", async c => {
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
