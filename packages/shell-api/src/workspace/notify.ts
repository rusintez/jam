import type { IWorkspaceEvent } from "../contracts";
import type { Env } from "../env";

export const notifyWorkspace = async (
  env: Env,
  workspaceId: string,
  event: IWorkspaceEvent,
) => {
  try {
    const id = env.WORKSPACE.idFromName(`workspace:${workspaceId}`);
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
