import type { Env } from "../env";
import {
  createSpriteService,
  deleteSpriteService,
  ensureSandbox,
  execInSandbox,
  listSpriteServices,
  setSandboxPublicUrl,
  stopSpriteService,
  writeSpriteFile,
  type ISpriteService,
} from "../sandboxes/client";
import {
  SITE_PORTAL_PORT,
  SITE_PORTAL_SERVICE,
  SITE_PORTAL_VERSION_LINE,
  sitePortalScript,
} from "./portal-script";
import {
  reconfigureConflicts,
  restoreServices,
  type IServiceTarget,
} from "./service-config";

type IPortalRow = {
  sandbox_id: string;
  workspace_id: string;
  secret: string;
  created_at: number;
};

export const getPortalSecret = async (env: Env, sandboxId: string) => {
  const row = await env.DB.prepare(
    "SELECT * FROM sandbox_portals WHERE sandbox_id = ?",
  )
    .bind(sandboxId)
    .first<IPortalRow>();
  return row?.secret ?? null;
};

const savePortalRow = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  secret: string,
) => {
  await env.DB.prepare(
    `INSERT INTO sandbox_portals (sandbox_id, workspace_id, secret, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(sandbox_id) DO UPDATE SET
       workspace_id = excluded.workspace_id,
       secret = excluded.secret`,
  )
    .bind(sandboxId, workspaceId, secret, Date.now())
    .run();
};

const removePortalService = async (env: Env, input: IServiceTarget) => {
  const services = await listSpriteServices(
    env,
    input.workspaceId,
    input.sandboxId,
  ).catch(() => [] as ISpriteService[]);
  if (!services.some(service => service.name === SITE_PORTAL_SERVICE)) return;
  await stopSpriteService(
    env,
    input.workspaceId,
    input.sandboxId,
    SITE_PORTAL_SERVICE,
  ).catch(() => undefined);
  await deleteSpriteService(
    env,
    input.workspaceId,
    input.sandboxId,
    SITE_PORTAL_SERVICE,
  ).catch(() => undefined);
};

const writePortalScript = async (env: Env, input: IServiceTarget) => {
  await ensureSandbox(env, input.workspaceId, input.sandboxId);
  await setSandboxPublicUrl(env, input.workspaceId, input.sandboxId);
  await writeSpriteFile(
    env,
    input.workspaceId,
    input.sandboxId,
    "shell-sites/portal.py",
    sitePortalScript,
  );
};

const portalScriptCurrent = async (env: Env, input: IServiceTarget) => {
  const result = await execInSandbox(
    env,
    input.workspaceId,
    input.sandboxId,
    "head -n 1 /home/sprite/shell-sites/portal.py 2>/dev/null || true",
    { cwd: "/home/sprite", timeoutMs: 10_000 },
  ).catch(() => null);
  return result?.stdout.trim() === SITE_PORTAL_VERSION_LINE;
};

const launchPortal = async (
  env: Env,
  input: IServiceTarget,
  secret: string,
) => {
  await createSpriteService(
    env,
    input.workspaceId,
    input.sandboxId,
    SITE_PORTAL_SERVICE,
    {
      cmd: "python3",
      args: ["/home/sprite/shell-sites/portal.py"],
      dir: "/home/sprite",
      env: { SHELL_PORTAL_SECRET: secret },
      http_port: SITE_PORTAL_PORT,
    },
  );
};

const waitPortal = async (env: Env, input: IServiceTarget) => {
  const result = await execInSandbox(
    env,
    input.workspaceId,
    input.sandboxId,
    `for i in $(seq 1 30); do curl -fsS http://127.0.0.1:${SITE_PORTAL_PORT}/__shell_portal/health >/dev/null 2>&1 && exit 0; sleep 0.2; done; exit 1`,
    { cwd: "/home/sprite", timeoutMs: 15_000 },
  );
  if (result.exitCode !== 0) {
    throw new Error("Site proxy portal did not start");
  }
};

const portalReady = async (env: Env, input: IServiceTarget) => {
  const services = await listSpriteServices(
    env,
    input.workspaceId,
    input.sandboxId,
  ).catch(() => [] as ISpriteService[]);
  const portal = services.find(s => s.name === SITE_PORTAL_SERVICE);
  if (
    portal?.http_port !== SITE_PORTAL_PORT ||
    portal.state?.status !== "running"
  ) {
    return false;
  }
  return portalScriptCurrent(env, input);
};

export const ensureSitePortal = async (env: Env, input: IServiceTarget) => {
  const existing = await getPortalSecret(env, input.sandboxId);
  if (existing && (await portalReady(env, input))) return existing;
  await removePortalService(env, input);
  await writePortalScript(env, input);
  const services = await listSpriteServices(
    env,
    input.workspaceId,
    input.sandboxId,
  ).catch(() => [] as ISpriteService[]);
  const conflicts = services.filter(
    service =>
      service.name !== SITE_PORTAL_SERVICE &&
      typeof service.http_port === "number" &&
      service.http_port > 0,
  );
  const reconfig =
    conflicts.length > 0
      ? await reconfigureConflicts(env, input, services, conflicts)
      : null;
  const secret =
    existing ??
    `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
  try {
    await launchPortal(env, input, secret);
    await waitPortal(env, input);
  } catch (error) {
    await removePortalService(env, input);
    if (reconfig) await restoreServices(env, input, reconfig);
    throw error;
  }
  await savePortalRow(env, input.workspaceId, input.sandboxId, secret);
  return secret;
};
