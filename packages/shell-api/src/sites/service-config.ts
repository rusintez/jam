import type { Env } from "../env";
import {
  createSpriteService,
  deleteSpriteService,
  stopSpriteService,
  type ISpriteService,
} from "../sandboxes/client";

export type IServiceTarget = { workspaceId: string; sandboxId: string };

type IServiceSpec = {
  name: string;
  cmd: string;
  args: string[];
  env: Record<string, string>;
  dir: string;
  needs: string[];
  http_port?: number;
};

export type IReconfigureResult = {
  original: IServiceSpec[];
  deleteOrder: string[];
  createOrder: string[];
};

const specOf = (service: ISpriteService, keepHttpPort: boolean) => {
  const spec: IServiceSpec = {
    name: service.name,
    cmd: service.cmd || "",
    args: service.args || [],
    env: service.env || {},
    dir: service.dir || "/home/sprite",
    needs: service.needs || [],
  };
  if (keepHttpPort && typeof service.http_port === "number") {
    spec.http_port = service.http_port;
  }
  return spec;
};

const serviceBody = (spec: IServiceSpec) => {
  const body: {
    cmd: string;
    args?: string[];
    env?: Record<string, string>;
    dir?: string;
    needs?: string[];
    http_port?: number;
  } = {
    cmd: spec.cmd,
    args: spec.args,
    env: spec.env,
    dir: spec.dir,
    needs: spec.needs,
  };
  if (spec.http_port) body.http_port = spec.http_port;
  return body;
};

const withDependents = (services: ISpriteService[], roots: Set<string>) => {
  const result = new Set(roots);
  let changed = true;
  while (changed) {
    changed = false;
    for (const service of services) {
      if (result.has(service.name)) continue;
      if ((service.needs ?? []).some(dep => result.has(dep))) {
        result.add(service.name);
        changed = true;
      }
    }
  }
  return result;
};

const hasDependent = (
  remaining: Set<string>,
  byName: Map<string, ISpriteService>,
  name: string,
) => {
  for (const other of remaining) {
    if (other === name) continue;
    if ((byName.get(other)?.needs ?? []).includes(name)) return true;
  }
  return false;
};

const deletionOrder = (
  names: Set<string>,
  byName: Map<string, ISpriteService>,
) => {
  const remaining = new Set(names);
  const order: string[] = [];
  while (remaining.size > 0) {
    let next: string | null = null;
    for (const name of remaining) {
      if (hasDependent(remaining, byName, name)) continue;
      next = name;
      break;
    }
    if (!next) {
      order.push(...remaining);
      break;
    }
    order.push(next);
    remaining.delete(next);
  }
  return order;
};

const removeServices = async (
  env: Env,
  input: IServiceTarget,
  names: string[],
) => {
  for (const name of names) {
    await stopSpriteService(
      env,
      input.workspaceId,
      input.sandboxId,
      name,
    ).catch(() => undefined);
    await deleteSpriteService(
      env,
      input.workspaceId,
      input.sandboxId,
      name,
    ).catch(() => undefined);
  }
};

const startServices = async (
  env: Env,
  input: IServiceTarget,
  specs: IServiceSpec[],
) => {
  for (const spec of specs) {
    if (!spec.cmd) continue;
    await createSpriteService(
      env,
      input.workspaceId,
      input.sandboxId,
      spec.name,
      serviceBody(spec),
    );
  }
};

export const reconfigureConflicts = async (
  env: Env,
  input: IServiceTarget,
  services: ISpriteService[],
  conflicts: ISpriteService[],
): Promise<IReconfigureResult> => {
  const byName = new Map(services.map(service => [service.name, service]));
  const closure = withDependents(
    services,
    new Set(conflicts.map(service => service.name)),
  );
  const delOrder = deletionOrder(closure, byName);
  const createOrder = delOrder.toReversed();
  const original = delOrder.map(name => specOf(byName.get(name)!, true));
  const recreated = createOrder.map(name => specOf(byName.get(name)!, false));
  await removeServices(env, input, delOrder);
  await startServices(env, input, recreated);
  return { original, deleteOrder: delOrder, createOrder };
};

export const restoreServices = async (
  env: Env,
  input: IServiceTarget,
  reconfig: IReconfigureResult,
) => {
  await removeServices(env, input, reconfig.deleteOrder);
  const byName = new Map(reconfig.original.map(spec => [spec.name, spec]));
  const specs = reconfig.createOrder
    .map(name => byName.get(name))
    .filter((spec): spec is IServiceSpec => Boolean(spec));
  await startServices(env, input, specs);
};
