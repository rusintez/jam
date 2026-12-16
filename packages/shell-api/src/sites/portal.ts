import type { Env } from "../env";
import {
  createSpriteService,
  ensureSandbox,
  execInSandbox,
  listSpriteServices,
  setSandboxPublicUrl,
  updateSpriteService,
  writeSpriteFile,
  type ISpriteService,
} from "../sandboxes/client";
import {
  SITE_PORTAL_PORT,
  SITE_PORTAL_SERVICE,
  sitePortalScript,
} from "./portal-script";

type IPortalRow = {
  sandbox_id: string;
  workspace_id: string;
  secret: string;
  created_at: number;
};

const portalSecretValue = () =>
  `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;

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

const baseServiceBody = (service: ISpriteService) => ({
  cmd: service.cmd || "",
  args: service.args || [],
  env: service.env || {},
  dir: service.dir || "/home/sprite",
  needs: service.needs || [],
});

const serviceBody = (service: ISpriteService, keepHttpPort = false) => {
  const body = baseServiceBody(service);
  if (keepHttpPort && service.http_port) {
    return { ...body, http_port: service.http_port };
  }
  return body;
};

const restoreConflicting = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  conflicts: ISpriteService[],
) => {
  for (const service of conflicts) {
    if (!service.cmd || !service.http_port) continue;
    await updateSpriteService(
      env,
      workspaceId,
      sandboxId,
      service.name,
      serviceBody(service, true),
    ).catch(() => undefined);
  }
};

const waitPortal = async (env: Env, workspaceId: string, sandboxId: string) => {
  const result = await execInSandbox(
    env,
    workspaceId,
    sandboxId,
    `for i in $(seq 1 30); do curl -fsS http://127.0.0.1:${SITE_PORTAL_PORT}/__shell_portal/health >/dev/null 2>&1 && exit 0; sleep 0.2; done; exit 1`,
    { cwd: "/home/sprite", timeoutMs: 15_000 },
  );
  if (result.exitCode !== 0) {
    throw new Error("Site proxy portal did not start");
  }
};

const portalServiceReady = (services: ISpriteService[]) =>
  services.some(
    service =>
      service.name === SITE_PORTAL_SERVICE &&
      service.http_port === SITE_PORTAL_PORT &&
      service.state?.status === "running",
  );

const preparePortal = async (
  env: Env,
  input: { workspaceId: string; sandboxId: string },
) => {
  await ensureSandbox(env, input.workspaceId, input.sandboxId);
  await setSandboxPublicUrl(env, input.workspaceId, input.sandboxId);
  await writeSpriteFile(
    env,
    input.workspaceId,
    input.sandboxId,
    "shell-sites/portal.py",
    sitePortalScript,
  );
  const services = await listSpriteServices(
    env,
    input.workspaceId,
    input.sandboxId,
  );
  const conflicts = services.filter(
    service =>
      service.name !== SITE_PORTAL_SERVICE &&
      typeof service.http_port === "number" &&
      service.http_port > 0,
  );
  for (const service of conflicts) {
    await updateSpriteService(
      env,
      input.workspaceId,
      input.sandboxId,
      service.name,
      serviceBody(service, false),
    );
  }
  return conflicts;
};

const launchPortal = async (
  env: Env,
  input: { workspaceId: string; sandboxId: string },
  secret: string,
  conflicts: ISpriteService[],
) => {
  try {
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
  } catch (error) {
    await restoreConflicting(
      env,
      input.workspaceId,
      input.sandboxId,
      conflicts,
    );
    throw error;
  }
};

const hasRunningPortal = async (
  env: Env,
  input: { workspaceId: string; sandboxId: string },
) => {
  try {
    const services = await listSpriteServices(
      env,
      input.workspaceId,
      input.sandboxId,
    );
    return portalServiceReady(services);
  } catch {
    return false;
  }
};

export const ensureSitePortal = async (
  env: Env,
  input: { workspaceId: string; sandboxId: string },
) => {
  const existing = await getPortalSecret(env, input.sandboxId);
  if (existing && (await hasRunningPortal(env, input))) return existing;
  const conflicts = await preparePortal(env, input);
  const secret = existing ?? portalSecretValue();
  await launchPortal(env, input, secret, conflicts);
  await savePortalRow(env, input.workspaceId, input.sandboxId, secret);
  await waitPortal(env, input.workspaceId, input.sandboxId);
  return secret;
};
