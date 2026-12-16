import type {
  IWorkspaceFileEntry,
  IWorkspaceFiles,
  IWorkspaceMetrics,
  IWorkspaceRuntime,
  IWorkspaceService,
} from "../contracts";
import { getWorkspaceAccess } from "../db/workspaces";
import type { Env } from "../env";
import {
  ensureSandbox,
  execInSandbox,
  listSpriteServices,
  type ISpriteService,
} from "../sandboxes/client";
import {
  listWorkspaceSandboxRows,
  updateSandboxStatus,
  type ISandboxRow,
} from "../sandboxes/store";
import { ShellServiceError } from "../mcp/service/core";
import { desktopOrigin } from "./desktop-config";

export type IWorkspaceAccess = {
  userId: string;
  workspaceId: string;
  sandbox: ISandboxRow;
  accountId: string;
};

export const requireWorkspaceSandbox = async (
  env: Env,
  userId: string,
  workspaceId: string,
  sandboxId: string,
): Promise<IWorkspaceAccess> => {
  const access = await getWorkspaceAccess(env.DB, userId, workspaceId);
  if (!access || access.role !== "principal") {
    throw new ShellServiceError("Forbidden", 403);
  }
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

export const ensureWorkspaceRuntime = async (
  env: Env,
  access: IWorkspaceAccess,
) => {
  const info = await ensureSandbox(env, access.workspaceId, access.sandbox.id);
  const status = info.status || "cold";
  if (status !== access.sandbox.status) {
    await updateSandboxStatus(env.DB, access.sandbox.id, status).catch(
      () => undefined,
    );
  }
  return info;
};

const parseFiles = (output: string): IWorkspaceFiles => {
  const lines = output.split("\n").filter(Boolean);
  const truncated = lines.length > 2000;
  const entries: IWorkspaceFileEntry[] = [];
  for (const line of lines.slice(0, 2000)) {
    const [kind, rawSize, ...rest] = line.split("\t");
    const path = rest.join("\t").trim();
    if (!path) continue;
    entries.push({
      path,
      name: path.split("/").pop() ?? path,
      kind: kind === "d" ? "directory" : "file",
      size: kind === "d" ? undefined : Number(rawSize) || 0,
    });
  }
  return { entries, truncated };
};

export const listWorkspaceFiles = async (
  env: Env,
  access: IWorkspaceAccess,
): Promise<IWorkspaceFiles> => {
  await ensureWorkspaceRuntime(env, access);
  const result = await execInSandbox(
    env,
    access.workspaceId,
    access.sandbox.id,
    "find /workspace -maxdepth 6 \\( -name node_modules -o -name .git -o -name .venv -o -name __pycache__ \\) -prune -o -printf '%y\\t%s\\t%P\\n' 2>/dev/null | sort | head -n 2001",
    { cwd: "/home/sprite", timeoutMs: 30_000 },
  );
  return parseFiles(result.stdout);
};

const numberField = (lines: string[], key: string) => {
  const prefix = `${key}=`;
  const line = lines.find(item => item.startsWith(prefix));
  const value = line ? Number(line.slice(prefix.length)) : 0;
  return Number.isFinite(value) && value >= 0 ? value : 0;
};

const parseMetrics = (output: string): IWorkspaceMetrics => {
  const lines = output.split("\n").map(line => line.trim());
  const memoryTotal = numberField(lines, "mem_total");
  const memoryUsed = numberField(lines, "mem_used");
  const diskTotal = numberField(lines, "disk_total");
  const diskUsed = numberField(lines, "disk_used");
  return {
    cpuPercent: Math.min(100, numberField(lines, "cpu")),
    cpuCores: Math.max(1, Math.round(numberField(lines, "cores"))),
    memoryUsedBytes: memoryUsed,
    memoryTotalBytes: memoryTotal,
    diskUsedBytes: diskUsed,
    diskTotalBytes: diskTotal,
  };
};

const METRICS_COMMAND = `read -r _ a b c d e f g h i j < /proc/stat
t1=$((a+b+c+d+e+f+g+h)); i1=$((d+e))
sleep 0.2
read -r _ a b c d e f g h i j < /proc/stat
t2=$((a+b+c+d+e+f+g+h)); i2=$((d+e))
cpu=0
if [ "$t2" -gt "$t1" ]; then cpu=$(( 100 * ((t2 - t1) - (i2 - i1)) / (t2 - t1) )); fi
mem_total=$(awk '/MemTotal:/{print $2*1024}' /proc/meminfo)
mem_avail=$(awk '/MemAvailable:/{print $2*1024}' /proc/meminfo)
mem_used=$((mem_total - mem_avail))
disk_used=$(df -B1 --output=used /workspace 2>/dev/null | tail -1 | tr -d ' ')
disk_total=$(df -B1 --output=size /workspace 2>/dev/null | tail -1 | tr -d ' ')
cores=$(nproc 2>/dev/null || echo 1)
echo cpu=$cpu
echo cores=$cores
echo mem_used=$mem_used
echo mem_total=$mem_total
echo disk_used=\${disk_used:-0}
echo disk_total=\${disk_total:-0}`;

const getMetrics = async (env: Env, access: IWorkspaceAccess) => {
  const result = await execInSandbox(
    env,
    access.workspaceId,
    access.sandbox.id,
    METRICS_COMMAND,
    { cwd: "/home/sprite", timeoutMs: 20_000 },
  );
  return parseMetrics(result.stdout);
};

type IListeningPort = { port: number; process: string };

const parsePortLine = (line: string): IListeningPort | null => {
  const parts = line.trim().split(/\s+/);
  if (parts.length < 4) return null;
  const local = parts[3] ?? "";
  const port = Number(local.slice(local.lastIndexOf(":") + 1));
  if (!Number.isInteger(port) || port <= 0) return null;
  const match = /users:\(\("([^"]+)"/.exec(line);
  return { port, process: match?.[1] ?? "unknown" };
};

const parsePorts = (output: string): IListeningPort[] => {
  const byPort = new Map<number, IListeningPort>();
  for (const line of output.split("\n")) {
    const parsed = parsePortLine(line);
    if (parsed && !byPort.has(parsed.port)) byPort.set(parsed.port, parsed);
  }
  return [...byPort.values()].toSorted((a, b) => a.port - b.port);
};

const getListeningPorts = async (env: Env, access: IWorkspaceAccess) => {
  const result = await execInSandbox(
    env,
    access.workspaceId,
    access.sandbox.id,
    "ss -ltnpH 2>/dev/null || ss -ltnH 2>/dev/null || true",
    { cwd: "/home/sprite", timeoutMs: 15_000 },
  );
  return parsePorts(result.stdout);
};

const spriteHost = (url: string | null) => {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
};

const serviceRoute = (
  env: Env,
  sprite: string | null,
  service: ISpriteService,
) => {
  const desktop = desktopOrigin(env);
  if (service.name === "kasmvnc") {
    return {
      hostname: new URL(desktop).hostname,
      url: `${desktop}/`,
      port: service.http_port ?? 8080,
    };
  }
  const httpPort = service.http_port ?? null;
  if (httpPort && sprite) {
    return { hostname: sprite, url: `https://${sprite}/`, port: httpPort };
  }
  return { hostname: "127.0.0.1", url: null, port: httpPort };
};

const serviceProcess = (
  service: ISpriteService,
  ports: IListeningPort[],
  port: number | null,
) => {
  if (service.cmd) return service.cmd;
  const listening = ports.find(item => item.port === port);
  return listening ? listening.process : service.name;
};

const servicePort = (
  service: ISpriteService,
  ports: IListeningPort[],
  port: number | null,
) => {
  if (port !== null) return port;
  const listening = ports.find(item => item.port === service.http_port);
  return listening ? listening.port : null;
};

const serviceView = (
  env: Env,
  sprite: string | null,
  service: ISpriteService,
  ports: IListeningPort[],
): IWorkspaceService => {
  const route = serviceRoute(env, sprite, service);
  const port = servicePort(service, ports, route.port ?? null);
  return {
    name: service.name,
    process: serviceProcess(service, ports, port),
    status: service.state?.status ?? "unknown",
    hostname: route.hostname,
    port,
    path: "/",
    url: route.url,
  };
};

const portViews = (ports: IListeningPort[], services: IWorkspaceService[]) => {
  const claimed = new Set(
    services.map(service => service.port).filter(port => port !== null),
  );
  return ports
    .filter(port => !claimed.has(port.port))
    .map(port => ({
      name: `port-${port.port}`,
      process: port.process,
      status: "listening",
      hostname: "127.0.0.1",
      port: port.port,
      path: "/",
      url: null,
    }));
};

export const getWorkspaceRuntime = async (
  env: Env,
  access: IWorkspaceAccess,
): Promise<IWorkspaceRuntime> => {
  const info = await ensureWorkspaceRuntime(env, access);
  const [rawServices, metrics, ports] = await Promise.all([
    listSpriteServices(env, access.workspaceId, access.sandbox.id),
    getMetrics(env, access),
    getListeningPorts(env, access),
  ]);
  const host = spriteHost(info.url);
  const services = rawServices.map(service =>
    serviceView(env, host, service, ports),
  );
  await updateSandboxStatus(env.DB, access.sandbox.id, "running").catch(
    () => undefined,
  );
  return {
    sandboxId: access.sandbox.id,
    hostname: host,
    status: info.status === "cold" ? "running" : info.status || "running",
    metrics,
    services: [...services, ...portViews(ports, services)],
  };
};
