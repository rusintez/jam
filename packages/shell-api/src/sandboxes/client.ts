import type { Env } from "../env";

export type ISandboxExecResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

type ISandboxInfo = {
  id: string;
  name: string;
  status: string;
  url: string | null;
};

const API_ORIGIN = "https://api.sprites.dev";
const EXEC_TIMEOUT_MS = 120_000;

const tokenOf = (env: Env) => env.SPRITES_TOKEN ?? env.SPRITE_TOKEN;

const cleanPart = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9-]/g, "-");

const sandboxName = (workspaceId: string, sandboxId: string) => {
  const ws = cleanPart(workspaceId);
  const sb = cleanPart(sandboxId);
  const full = `shell-${ws}-${sb}`;
  if (full.length <= 57) return full.replace(/-+$/g, "");
  const shortSb = sb.startsWith("sb-")
    ? `sb-${sb.slice(3, 11)}`
    : sb.slice(0, 8);
  return `shell-${ws}-${shortSb}`.slice(0, 57).replace(/-+$/g, "");
};

const request = async (
  env: Env,
  path: string,
  init: RequestInit = {},
  timeoutMs = 30_000,
  externalSignal?: AbortSignal,
) => {
  const token = tokenOf(env);
  if (!token) throw new Error("Sandbox provider is not configured");
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onAbort, { once: true });
  try {
    return await fetch(`${env.SPRITE_API_URL ?? API_ORIGIN}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onAbort);
  }
};

const getInfo = async (
  env: Env,
  name: string,
): Promise<ISandboxInfo | null> => {
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}`,
  );
  if (response.status === 404) return null;
  if (!response.ok)
    throw new Error(`Sandbox lookup failed (${response.status})`);
  const body = (await response.json()) as {
    id?: string;
    name: string;
    url?: string | null;
    status?: string;
  };
  return {
    id: body.id ?? body.name,
    name: body.name,
    status: body.status ?? "unknown",
    url: body.url ?? null,
  };
};

const create = async (env: Env, name: string) => {
  const response = await request(env, "/v1/sprites", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name,
      labels: ["uikit-shell=sandbox"],
      url_settings: { auth: "sprite", private_access: "admins" },
    }),
  });
  if (response.ok) return;
  if (response.status === 409) return;
  throw new Error(`Sandbox create failed (${response.status})`);
};

const ensure = async (env: Env, name: string): Promise<ISandboxInfo> => {
  const existing = await getInfo(env, name);
  if (existing) return existing;
  await create(env, name);
  const created = await getInfo(env, name);
  if (!created) throw new Error("Sandbox was not created");
  return created;
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const decodeFrames = (bytes: Uint8Array): ISandboxExecResult => {
  const decoder = new TextDecoder();
  const stdout: string[] = [];
  const stderr: string[] = [];
  let exitCode = 0;
  let cursor = 0;
  while (cursor < bytes.length) {
    const stream = bytes[cursor++];
    let end = cursor;
    while (end < bytes.length && ![1, 2, 3].includes(bytes[end])) end += 1;
    const payload = bytes.subarray(cursor, end);
    if (stream === 1) stdout.push(decoder.decode(payload));
    if (stream === 2) stderr.push(decoder.decode(payload));
    if (stream === 3) exitCode = payload[0] ?? 0;
    cursor = end;
  }
  return { exitCode, stdout: stdout.join(""), stderr: stderr.join("") };
};

const prepared = new Set<string>();

export const ensureSandbox = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const info = await ensure(env, name);
  if (!prepared.has(name)) {
    await execInSandbox(env, workspaceId, sandboxId, "mkdir -p /workspace", {
      cwd: "/home/sprite",
      timeoutMs: 30_000,
    }).catch(() => undefined);
    prepared.add(name);
  }
  return info;
};

export const execInSandbox = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  command: string,
  options: {
    cwd?: string;
    timeoutMs?: number;
    signal?: AbortSignal;
  } = {},
): Promise<ISandboxExecResult> => {
  const name = sandboxName(workspaceId, sandboxId);
  const query = new URLSearchParams();
  for (const arg of ["/bin/sh", "-c", command]) query.append("cmd", arg);
  query.set("path", "/bin/sh");
  query.set("dir", options.cwd ?? "/workspace");
  const timeoutMs = options.timeoutMs ?? EXEC_TIMEOUT_MS;
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await request(
      env,
      `/v1/sprites/${encodeURIComponent(name)}/exec?${query}`,
      { method: "POST" },
      timeoutMs,
      options.signal,
    );
    if (response.ok)
      return decodeFrames(new Uint8Array(await response.arrayBuffer()));
    lastStatus = response.status;
    if (response.status !== 503) break;
    await wait(800 * (attempt + 1));
  }
  throw new Error(`Sandbox command failed (${lastStatus})`);
};

const normalizePath = (raw: string) => {
  const input = raw.trim();
  const rooted = input.startsWith("/") ? input : `/workspace/${input}`;
  const parts: string[] = [];
  for (const part of rooted.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  const absolute = `/${parts.join("/")}`;
  if (absolute !== "/workspace" && !absolute.startsWith("/workspace/")) {
    throw new Error("Sandbox paths must stay under /workspace");
  }
  return absolute;
};

export const readSandboxFile = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  filePath: string,
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const path = normalizePath(filePath);
  const query = new URLSearchParams({ path, workingDir: "/workspace" });
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/fs/read?${query}`,
  );
  if (!response.ok) throw new Error(`Sandbox read failed (${response.status})`);
  return await response.text();
};

export const writeSandboxFile = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  filePath: string,
  content: string,
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const path = normalizePath(filePath);
  const query = new URLSearchParams({
    path,
    workingDir: "/workspace",
    mkdirParents: "true",
  });
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/fs/write?${query}`,
    {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: content,
    },
  );
  if (!response.ok)
    throw new Error(`Sandbox write failed (${response.status})`);
  return path;
};

export const listSandboxFiles = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  root = "/workspace",
) => {
  const path = normalizePath(root);
  const command = `find '${path}' -maxdepth 2 -printf '%y\\t%s\\t%p\\n' 2>/dev/null | sort`;
  const result = await execInSandbox(env, workspaceId, sandboxId, command, {
    cwd: "/workspace",
    timeoutMs: 30_000,
  });
  return result.stdout
    .split("\n")
    .filter(Boolean)
    .map(line => {
      const [kind, size, ...rest] = line.split("\t");
      const absolute = rest.join("\t");
      return {
        directory: kind === "d",
        size: Number(size) || 0,
        path: absolute,
      };
    })
    .filter(file => file.path && file.path !== path)
    .slice(0, 200);
};

export const sandboxClientName = sandboxName;
export const sandboxRequestTokenConfigured = (env: Env) =>
  Boolean(tokenOf(env));

export type { ISandboxInfo };

export const getSandboxInfo = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
) => getInfo(env, sandboxName(workspaceId, sandboxId));

export const setSandboxPublicUrl = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url_settings: { auth: "public" } }),
    },
  );
  if (!response.ok) {
    throw new Error(`Could not update workspace URL (${response.status})`);
  }
};

export type ISpriteService = {
  name: string;
  cmd?: string;
  args?: string[];
  env?: Record<string, string>;
  dir?: string;
  http_port?: number | null;
  needs?: string[];
  state?: { status?: string; pid?: number } | null;
};

export const listSpriteServices = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
): Promise<ISpriteService[]> => {
  const name = sandboxName(workspaceId, sandboxId);
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/services`,
  );
  if (!response.ok) {
    if (response.status === 404) return [];
    throw new Error(`Workspace services failed (${response.status})`);
  }
  const body = (await response.json()) as
    | ISpriteService[]
    | { services?: ISpriteService[] };
  return Array.isArray(body) ? body : (body.services ?? []);
};

export const createSpriteService = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  serviceName: string,
  body: {
    cmd: string;
    args?: string[];
    env?: Record<string, string>;
    dir?: string;
    http_port?: number;
    needs?: string[];
  },
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/services/${encodeURIComponent(serviceName)}`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    25_000,
  );
  if (!response.ok) {
    throw new Error(`Could not start workspace service (${response.status})`);
  }
};

export const updateSpriteService = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  serviceName: string,
  body: {
    cmd: string;
    args?: string[];
    env?: Record<string, string>;
    dir?: string;
    http_port?: number;
    needs?: string[];
  },
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/services/${encodeURIComponent(serviceName)}`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    25_000,
  );
  if (!response.ok) {
    throw new Error(`Could not update workspace service (${response.status})`);
  }
};

export const stopSpriteService = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  serviceName: string,
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/services/${encodeURIComponent(serviceName)}/stop`,
    { method: "POST" },
    15_000,
  ).catch(() => null);
  if (response && !response.ok && response.status !== 404) {
    throw new Error(`Could not stop workspace service (${response.status})`);
  }
};

export const deleteSpriteService = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  serviceName: string,
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/services/${encodeURIComponent(serviceName)}`,
    { method: "DELETE" },
    15_000,
  ).catch(() => null);
  if (response && !response.ok && response.status !== 404) {
    throw new Error(`Could not delete workspace service (${response.status})`);
  }
};

export const deleteSprite = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
) => {
  const name = sandboxName(workspaceId, sandboxId);
  await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}`,
    { method: "DELETE" },
    20_000,
  ).catch(() => undefined);
};

export const writeSpriteFile = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  path: string,
  content: string,
  workingDir = "/home/sprite",
) => {
  const name = sandboxName(workspaceId, sandboxId);
  const query = new URLSearchParams({
    path,
    workingDir,
    mkdirParents: "true",
  });
  const response = await request(
    env,
    `/v1/sprites/${encodeURIComponent(name)}/fs/write?${query}`,
    {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: content,
    },
  );
  if (!response.ok) {
    throw new Error(`Workspace file write failed (${response.status})`);
  }
};
