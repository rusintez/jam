import { Hono, type Context } from "hono";
import { zCreateWorkspaceInput, zRenameWorkspaceInput } from "../contracts";
import type { AppEnv } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import {
  createWorkspace,
  deleteWorkspace,
  renameWorkspace,
} from "../workspaces/management";

const workspaces = new Hono<AppEnv>();

const errorStatus = (error: ShellServiceError) => {
  if (error.status === 401 || error.status === 403 || error.status === 404) {
    return error.status;
  }
  return error.status === 409 ? 409 : 400;
};

const fail = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    return c.json({ error: error.message }, errorStatus(error));
  }
  throw error;
};

workspaces.post("/workspaces", async c => {
  try {
    const parsed = zCreateWorkspaceInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json({ error: "Invalid workspace name" }, 400);
    return c.json(
      await createWorkspace(c.env, c.get("user"), parsed.data.name),
      201,
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.patch("/workspaces/:workspaceId", async c => {
  try {
    const parsed = zRenameWorkspaceInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json({ error: "Invalid workspace name" }, 400);
    return c.json(
      await renameWorkspace(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        parsed.data.name,
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

workspaces.delete("/workspaces/:workspaceId", async c => {
  try {
    return c.json(
      await deleteWorkspace(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

export { workspaces };
