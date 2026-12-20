import { getWorkspaceAccess } from "../db/workspaces";
import type { IUserRow } from "../db/rows";
import type { Env } from "../env";
import { ShellServiceError, writeAudit } from "../mcp/service/core";
import {
  ensureWorkspaceRuntime,
  type IWorkspaceAccess,
} from "../workspaces/runtime";
import { sandboxClientName } from "./client";
import { listWorkspaceSandboxRows } from "./store";

const API_ORIGIN = "https://api.sprites.dev";
const SPRITES_API_VERSION = "2026-12-01";
const SESSION_INFO_TIMEOUT_MS = 10_000;

export type IShellDimensions = { rows: number; cols: number };

export type IShellServerFrame =
  | { type: "session_info"; session_id?: string; tty?: boolean }
  | { type: "exit"; exit_code?: number };

const clampDimension = (
  value: unknown,
  fallback: number,
  min: number,
  max: number,
) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
};

export const parseShellDimensions = (
  rows: unknown,
  cols: unknown,
): IShellDimensions => ({
  rows: clampDimension(rows, 30, 1, 200),
  cols: clampDimension(cols, 120, 1, 400),
});

const sessionInfoFrame = (
  record: Record<string, unknown>,
): IShellServerFrame => ({
  type: "session_info",
  ...(typeof record.session_id === "string"
    ? { session_id: record.session_id }
    : {}),
  ...(typeof record.tty === "boolean" ? { tty: record.tty } : {}),
});

const exitFrame = (record: Record<string, unknown>): IShellServerFrame => ({
  type: "exit",
  ...(typeof record.exit_code === "number"
    ? { exit_code: record.exit_code }
    : {}),
});

export const parseShellServerText = (
  text: string,
): IShellServerFrame | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  if (record.type === "session_info") return sessionInfoFrame(record);
  if (record.type === "exit") return exitFrame(record);
  return null;
};

export const buildShellExecUrl = (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  options: IShellDimensions & { sessionId?: string | null },
) => {
  const name = sandboxClientName(workspaceId, sandboxId);
  const url = new URL(
    `/v1/sprites/${encodeURIComponent(name)}/exec`,
    env.SPRITE_API_URL ?? API_ORIGIN,
  );
  if (options.sessionId) {
    url.searchParams.set("id", options.sessionId);
    url.searchParams.set("output_offset", "0");
  } else {
    for (const arg of ["/bin/bash", "-l"]) {
      url.searchParams.append("cmd", arg);
    }
    url.searchParams.set("dir", "/workspace");
    url.searchParams.append("env", "TERM=xterm-256color");
    url.searchParams.append("env", "COLORTERM=truecolor");
  }
  // Sprites treats a reattached socket as non-TTY unless tty=true is repeated.
  url.searchParams.set("tty", "true");
  url.searchParams.set("rows", String(options.rows));
  url.searchParams.set("cols", String(options.cols));
  return url;
};

const isLinkedThreadMember = async (
  env: Env,
  userId: string,
  workspaceId: string,
  sandboxId: string,
) => {
  const row = await env.DB.prepare(
    `SELECT 1 AS ok
     FROM thread_resource_links l
     JOIN resources r ON r.id = l.resource_id
     JOIN threads t ON t.id = l.thread_id
     JOIN thread_members tm ON tm.thread_id = t.id
     WHERE l.resource_id = ? AND tm.user_id = ? AND t.workspace_id = ?
       AND t.archived_at IS NULL AND r.archived_at IS NULL
     LIMIT 1`,
  )
    .bind(sandboxId, userId, workspaceId)
    .first<{ ok: number }>();
  return Boolean(row);
};

export const requireShellSandboxAccess = async (
  env: Env,
  userId: string,
  workspaceId: string,
  sandboxId: string,
): Promise<IWorkspaceAccess> => {
  const access = await getWorkspaceAccess(env.DB, userId, workspaceId);
  if (!access) throw new ShellServiceError("Forbidden", 403);
  const linked =
    access.role === "principal" ||
    (await isLinkedThreadMember(env, userId, workspaceId, sandboxId));
  if (!linked) throw new ShellServiceError("Forbidden", 403);
  const rows = await listWorkspaceSandboxRows(env.DB, workspaceId);
  const sandbox = rows.find(row => row.id === sandboxId);
  if (!sandbox) throw new ShellServiceError("Workspace not found", 404);
  return {
    userId,
    workspaceId,
    sandbox,
    accountId: access.workspace.account_id,
  };
};

const storedSession = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
) =>
  (
    await env.DB.prepare(
      `SELECT session_id FROM sandbox_shell_sessions
       WHERE workspace_id = ? AND sandbox_id = ?`,
    )
      .bind(workspaceId, sandboxId)
      .first<{ session_id: string }>()
  )?.session_id ?? null;

const saveStoredSession = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  sessionId: string,
) => {
  await env.DB.prepare(
    `INSERT INTO sandbox_shell_sessions (workspace_id, sandbox_id, session_id, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(workspace_id, sandbox_id) DO UPDATE SET
       session_id = excluded.session_id,
       updated_at = excluded.updated_at`,
  )
    .bind(workspaceId, sandboxId, sessionId, Date.now())
    .run();
};

const clearStoredSession = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
) => {
  await env.DB.prepare(
    "DELETE FROM sandbox_shell_sessions WHERE workspace_id = ? AND sandbox_id = ?",
  )
    .bind(workspaceId, sandboxId)
    .run();
};

const shellSocketFromResponse = (
  response: Response,
  sessionId: string | null,
) => {
  const socket = response.webSocket;
  if (response.status === 101 && socket) {
    socket.accept();
    return socket;
  }
  void response.body?.cancel().catch(() => undefined);
  if (sessionId && response.status === 404) return null;
  throw new ShellServiceError(
    `Could not open workspace terminal (${response.status})`,
    502,
  );
};

const connectUpstream = async (
  env: Env,
  access: IWorkspaceAccess,
  dimensions: IShellDimensions,
  sessionId: string | null,
) => {
  const token = env.SPRITES_TOKEN ?? env.SPRITE_TOKEN;
  if (!token) {
    throw new ShellServiceError("Workspace terminal is not configured", 503);
  }
  const url = buildShellExecUrl(env, access.workspaceId, access.sandbox.id, {
    ...dimensions,
    sessionId,
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url, {
      headers: {
        authorization: `Bearer ${token}`,
        upgrade: "websocket",
        "sprites-api-version": SPRITES_API_VERSION,
      },
      signal: controller.signal,
    });
    return shellSocketFromResponse(response, sessionId);
  } catch (error) {
    if (error instanceof ShellServiceError) throw error;
    throw new ShellServiceError("Could not open workspace terminal", 502);
  } finally {
    clearTimeout(timer);
  }
};

type IOpenedShell = {
  upstream: WebSocket;
  sessionId: string | null;
  created: boolean;
};

const openUpstream = async (
  env: Env,
  access: IWorkspaceAccess,
  dimensions: IShellDimensions,
): Promise<IOpenedShell> => {
  const existing = await storedSession(
    env,
    access.workspaceId,
    access.sandbox.id,
  );
  if (existing) {
    const reused = await connectUpstream(env, access, dimensions, existing);
    if (reused) {
      return { upstream: reused, sessionId: existing, created: false };
    }
    await clearStoredSession(env, access.workspaceId, access.sandbox.id);
  }
  const upstream = await connectUpstream(env, access, dimensions, null);
  if (!upstream) {
    throw new ShellServiceError("Could not open workspace terminal", 502);
  }
  return { upstream, sessionId: null, created: true };
};

type IBridgeState = {
  upstream: WebSocket;
  sessionId: string | null;
  queued: Array<string | ArrayBuffer>;
  server: WebSocket | null;
  clientClosed: boolean;
};

const applyServerFrame = (
  env: Env,
  access: IWorkspaceAccess,
  state: IBridgeState,
  onSessionId: (sessionId: string) => void,
  frame: IShellServerFrame | null,
) => {
  if (frame?.type === "session_info" && frame.session_id && !state.sessionId) {
    state.sessionId = frame.session_id;
    onSessionId(frame.session_id);
  }
  if (frame?.type === "exit") {
    void clearStoredSession(env, access.workspaceId, access.sandbox.id);
  }
};

const bridgeMessages = (
  env: Env,
  access: IWorkspaceAccess,
  state: IBridgeState,
  onSessionId: (sessionId: string) => void,
) => {
  state.upstream.addEventListener("message", event => {
    const data = event.data as string | ArrayBuffer;
    if (typeof data === "string") {
      applyServerFrame(
        env,
        access,
        state,
        onSessionId,
        parseShellServerText(data),
      );
    }
    if (state.server) state.server.send(data);
    else state.queued.push(data);
  });
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const waitForSessionId = (
  env: Env,
  access: IWorkspaceAccess,
  state: IBridgeState,
) => {
  if (state.sessionId) return Promise.resolve(state.sessionId);
  const session = deferred<string>();
  bridgeMessages(env, access, state, session.resolve);
  const onClose = (event: CloseEvent) => {
    session.reject(new Error(event.reason || "Workspace terminal closed"));
  };
  state.upstream.addEventListener("close", onClose);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("Workspace terminal session timed out")),
      SESSION_INFO_TIMEOUT_MS,
    );
  });
  return Promise.race([session.promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
    state.upstream.removeEventListener("close", onClose);
  });
};

const readySession = async (
  env: Env,
  access: IWorkspaceAccess,
  state: IBridgeState,
) => {
  try {
    const sessionId = await waitForSessionId(env, access, state);
    state.sessionId = sessionId;
    return sessionId;
  } catch (error) {
    try {
      state.upstream.close();
    } catch {
      // Already closed.
    }
    throw new ShellServiceError(
      error instanceof Error ? error.message : "Workspace terminal failed",
      502,
    );
  }
};

const recordNewSession = async (
  env: Env,
  access: IWorkspaceAccess,
  actor: IUserRow,
  state: IBridgeState,
  opened: IOpenedShell,
) => {
  if (!opened.created || !state.sessionId) return;
  await saveStoredSession(
    env,
    access.workspaceId,
    access.sandbox.id,
    state.sessionId,
  );
  await writeAudit(env, actor, {
    workspaceId: access.workspaceId,
    accountId: access.accountId,
    kind: "workspace.shell_opened",
    data: { sandboxId: access.sandbox.id, name: access.sandbox.name },
  });
};

const wireBridge = (
  env: Env,
  access: IWorkspaceAccess,
  state: IBridgeState,
  server: WebSocket,
) => {
  server.addEventListener("message", event => {
    try {
      state.upstream.send(event.data);
    } catch {
      // Upstream may already be closed; the close handler tears down the pair.
    }
  });
  server.addEventListener("close", event => {
    state.clientClosed = true;
    try {
      state.upstream.close(event.code, event.reason);
    } catch {
      // Upstream may already be closed.
    }
  });
  state.upstream.addEventListener("close", event => {
    if (!state.clientClosed) {
      if (event.code === 1000) {
        void clearStoredSession(env, access.workspaceId, access.sandbox.id);
      }
      try {
        server.close(event.code, event.reason);
      } catch {
        // Browser socket may already be closed.
      }
    }
  });
};

const finishBridge = async (
  env: Env,
  access: IWorkspaceAccess,
  actor: IUserRow,
  state: IBridgeState,
  opened: IOpenedShell,
) => {
  await recordNewSession(env, access, actor, state, opened);
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  state.server = server;
  server.accept();
  wireBridge(env, access, state, server);
  for (const frame of state.queued) server.send(frame);
  state.queued.length = 0;
  return new Response(null, { status: 101, webSocket: client });
};

export const openShellBridge = async (
  env: Env,
  access: IWorkspaceAccess,
  actor: IUserRow,
  input: { rows?: unknown; cols?: unknown },
) => {
  const dimensions = parseShellDimensions(input.rows, input.cols);
  await ensureWorkspaceRuntime(env, access);
  const opened = await openUpstream(env, access, dimensions);
  const state: IBridgeState = {
    upstream: opened.upstream,
    sessionId: opened.sessionId,
    queued: [],
    server: null,
    clientClosed: false,
  };
  if (opened.sessionId) bridgeMessages(env, access, state, () => undefined);
  await readySession(env, access, state);
  return finishBridge(env, access, actor, state, opened);
};
