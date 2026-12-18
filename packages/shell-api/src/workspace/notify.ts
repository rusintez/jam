import type { IAccountEvent, IWorkspaceEvent } from "../contracts";
import type { Env } from "../env";

const broadcastTo = async (env: Env, name: string, event: unknown) => {
  try {
    const id = env.WORKSPACE.idFromName(name);
    const stub = env.WORKSPACE.get(id);
    await stub.fetch("https://workspace.internal/broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
  } catch {
    // Invalidation is best-effort; clients refetch on reconnect.
  }
};

export const notifyWorkspace = (
  env: Env,
  workspaceId: string,
  event: IWorkspaceEvent,
) => broadcastTo(env, `workspace:${workspaceId}`, event);

export const notifyAccount = (
  env: Env,
  accountId: string,
  event: IAccountEvent,
) => broadcastTo(env, `account:${accountId}`, event);
