import type {
  IWorkspaceDesktopSession,
  IWorkspaceDesktopState,
} from "../contracts";
import { parseCookies } from "../auth/session";
import type { Env } from "../env";
import {
  createSpriteService,
  deleteSpriteService,
  execInSandbox,
  getSandboxInfo,
  setSandboxPublicUrl,
  writeSpriteFile,
} from "../sandboxes/client";
import { signDesktopSession, verifyDesktopSession } from "./desktop-auth";
import {
  desktopCookieHeader,
  desktopCookieName,
  desktopOrigin,
} from "./desktop-config";
import { desktopBootstrapScript, desktopSetupService } from "./desktop-assets";
import {
  createDesktopRow,
  deleteDesktopRow,
  getDesktopRow,
  updateDesktopStatus,
  type IDesktopRow,
  type IDesktopStatus,
} from "./desktop-store";
import {
  ensureWorkspaceRuntime,
  requireWorkspaceSandbox,
  type IWorkspaceAccess,
} from "./runtime";
import { ShellServiceError } from "../mcp/service/core";

const STATUS_COMMAND =
  "if [ -f /home/sprite/shell-desktop/ready ]; then echo ready; elif [ -f /home/sprite/shell-desktop/failed ]; then echo failed; else echo provisioning; fi; echo ---LOG---; tail -c 3000 /home/sprite/shell-desktop/setup.log 2>/dev/null || true";

const readMarkers = async (env: Env, access: IWorkspaceAccess) => {
  const result = await execInSandbox(
    env,
    access.workspaceId,
    access.sandbox.id,
    STATUS_COMMAND,
    { cwd: "/home/sprite", timeoutMs: 15_000 },
  );
  const [first = "provisioning", ...rest] = result.stdout.split("\n");
  const logTail = rest.join("\n").replace(/^---LOG---\n?/, "");
  const status: IDesktopStatus =
    first.trim() === "ready"
      ? "ready"
      : first.trim() === "failed"
        ? "error"
        : "provisioning";
  return { status, logTail: logTail.trim() };
};

const startProvisioning = async (
  env: Env,
  access: IWorkspaceAccess,
  row: IDesktopRow,
) => {
  await ensureWorkspaceRuntime(env, access);
  await setSandboxPublicUrl(env, access.workspaceId, access.sandbox.id);
  await execInSandbox(
    env,
    access.workspaceId,
    access.sandbox.id,
    "mkdir -p /home/sprite/shell-desktop && rm -f /home/sprite/shell-desktop/ready /home/sprite/shell-desktop/failed && : > /home/sprite/shell-desktop/setup.log",
    { cwd: "/home/sprite", timeoutMs: 15_000 },
  );
  await writeSpriteFile(
    env,
    access.workspaceId,
    access.sandbox.id,
    "shell-desktop/bootstrap.sh",
    desktopBootstrapScript,
  );
  await updateDesktopStatus(env, access.sandbox.id, "provisioning");
  await createSpriteService(
    env,
    access.workspaceId,
    access.sandbox.id,
    desktopSetupService,
    {
      cmd: "/bin/sh",
      args: ["/home/sprite/shell-desktop/bootstrap.sh"],
      dir: "/home/sprite",
      env: {
        HOME: "/home/sprite",
        KASM_USER: row.kasm_user,
        KASM_PASSWORD: row.kasm_password,
      },
    },
  );
};

const ensureRow = async (
  env: Env,
  access: IWorkspaceAccess,
): Promise<IDesktopRow> =>
  (await getDesktopRow(env, access.sandbox.id)) ??
  createDesktopRow(env, access.workspaceId, access.sandbox.id);

const markReady = async (
  env: Env,
  access: IWorkspaceAccess,
  logTail: string,
) => {
  await updateDesktopStatus(env, access.sandbox.id, "ready");
  await deleteSpriteService(
    env,
    access.workspaceId,
    access.sandbox.id,
    desktopSetupService,
  );
  return { status: "ready" as const, logTail, error: null };
};

const markFailed = async (
  env: Env,
  access: IWorkspaceAccess,
  logTail: string,
) => {
  await updateDesktopStatus(
    env,
    access.sandbox.id,
    "error",
    "Desktop setup failed; check the setup log.",
  );
  await deleteSpriteService(
    env,
    access.workspaceId,
    access.sandbox.id,
    desktopSetupService,
  );
  return { status: "error" as const, logTail, error: "Desktop setup failed" };
};

const syncMarkers = async (env: Env, access: IWorkspaceAccess) => {
  const markers = await readMarkers(env, access);
  if (markers.status === "ready") {
    return markReady(env, access, markers.logTail);
  }
  if (markers.status === "error") {
    return markFailed(env, access, markers.logTail);
  }
  return {
    status: "provisioning" as const,
    logTail: markers.logTail,
    error: null,
  };
};

const syncDesktopState = async (
  env: Env,
  access: IWorkspaceAccess,
  row: IDesktopRow,
  retry = false,
): Promise<IWorkspaceDesktopState> => {
  if (row.status === "ready") {
    return { status: "ready", logTail: "", error: null };
  }
  if (row.status === "error" && !retry) {
    return { status: "error", logTail: "", error: row.error };
  }
  if (row.status === "missing" || retry) {
    await startProvisioning(env, access, row);
    return { status: "provisioning", logTail: "", error: null };
  }
  return syncMarkers(env, access);
};

export const ensureDesktop = async (
  env: Env,
  userId: string,
  workspaceId: string,
  sandboxId: string,
  retry = false,
): Promise<IWorkspaceDesktopState> => {
  const access = await requireWorkspaceSandbox(
    env,
    userId,
    workspaceId,
    sandboxId,
  );
  const row = await ensureRow(env, access);
  return syncDesktopState(env, access, row, retry);
};

export const getDesktopState = async (
  env: Env,
  userId: string,
  workspaceId: string,
  sandboxId: string,
) => {
  const access = await requireWorkspaceSandbox(
    env,
    userId,
    workspaceId,
    sandboxId,
  );
  const row = await getDesktopRow(env, access.sandbox.id);
  if (!row) return { status: "missing", logTail: "", error: null };
  return syncDesktopState(env, access, row);
};

export const createDesktopSession = async (
  env: Env,
  userId: string,
  workspaceId: string,
  sandboxId: string,
): Promise<{ session: IWorkspaceDesktopSession; cookie: string }> => {
  const access = await requireWorkspaceSandbox(
    env,
    userId,
    workspaceId,
    sandboxId,
  );
  const row = await getDesktopRow(env, access.sandbox.id);
  if (!row || row.status !== "ready") {
    throw new ShellServiceError("Desktop is not ready", 409);
  }
  const token = await signDesktopSession(env, {
    userId,
    workspaceId,
    sandboxId,
  });
  return {
    session: { url: `${desktopOrigin(env)}/` },
    cookie: desktopCookieHeader(env, token),
  };
};

const errorPage = (status: number, message: string) =>
  new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>Workspace desktop</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#18181b;color:#f4f4f5;font:16px/1.5 system-ui,sans-serif}main{max-width:32rem;padding:24px;text-align:center}p{color:#a1a1aa}</style></head><body><main><h1>Workspace desktop</h1><p>${message}</p></main></body></html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    },
  );

const spriteBase = (spriteUrl: string) => {
  const parsed = new URL(spriteUrl);
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname.endsWith(".sprites.app")
  ) {
    throw new Error("Invalid workspace URL");
  }
  return `${parsed.origin}/`;
};

const portalSecretFor = async (env: Env, sandboxId: string) => {
  const portal = await env.DB.prepare(
    "SELECT secret FROM sandbox_portals WHERE sandbox_id = ?",
  )
    .bind(sandboxId)
    .first<{ secret: string }>();
  return portal?.secret ?? null;
};

const desktopTarget = async (
  env: Env,
  session: { workspaceId: string; sandboxId: string },
) => {
  const row = await getDesktopRow(env, session.sandboxId);
  if (
    !row ||
    row.workspace_id !== session.workspaceId ||
    row.status !== "ready"
  ) {
    return null;
  }
  const info = await getSandboxInfo(
    env,
    session.workspaceId,
    session.sandboxId,
  );
  if (!info?.url) return null;
  try {
    return {
      row,
      base: spriteBase(info.url),
      portalSecret: await portalSecretFor(env, session.sandboxId),
    };
  } catch {
    return null;
  }
};

const proxyDesktop = async (
  request: Request,
  env: Env,
  session: { workspaceId: string; sandboxId: string },
) => {
  const target = await desktopTarget(env, session);
  if (!target) return errorPage(503, "Workspace desktop is not ready yet.");
  const incoming = new URL(request.url);
  const url = new URL(
    `${incoming.pathname.slice(1)}${incoming.search}`,
    target.base,
  );
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  headers.delete("authorization");
  headers.delete("x-shell-portal-secret");
  headers.set(
    "authorization",
    `Basic ${btoa(`${target.row.kasm_user}:${target.row.kasm_password}`)}`,
  );
  headers.set("x-shell-target-port", "8080");
  if (target.portalSecret) {
    headers.set("x-shell-portal-secret", target.portalSecret);
  }
  const method = request.method;
  return fetch(url, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });
};

export const handleDesktopRequest = async (request: Request, env: Env) => {
  const token = parseCookies(request.headers.get("cookie"))[desktopCookieName];
  const session = await verifyDesktopSession(env, token);
  if (!session)
    return errorPage(401, "Open a workspace desktop from Shell to connect.");
  try {
    return await proxyDesktop(request, env, session);
  } catch (error) {
    console.error("desktop proxy failed", error);
    return errorPage(502, "Could not reach the workspace desktop.");
  }
};

export const removeDesktop = async (env: Env, sandboxId: string) =>
  deleteDesktopRow(env, sandboxId);
