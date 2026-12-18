import { Hono, type Context } from "hono";
import { zProjectNameInput } from "../contracts";
import type { AppEnv } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import {
  createProject,
  deleteProject,
  renameProject,
} from "../mcp/service/manage-projects";

const projects = new Hono<AppEnv>();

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

projects.post("/workspaces/:workspaceId/projects", async c => {
  try {
    const parsed = zProjectNameInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ error: "Invalid project name" }, 400);
    return c.json(
      await createProject(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        parsed.data.name,
      ),
      201,
    );
  } catch (error) {
    return fail(c, error);
  }
});

projects.patch("/workspaces/:workspaceId/projects/:projectId", async c => {
  try {
    const parsed = zProjectNameInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ error: "Invalid project name" }, 400);
    return c.json(
      await renameProject(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        c.req.param("projectId") ?? "",
        parsed.data.name,
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

projects.delete("/workspaces/:workspaceId/projects/:projectId", async c => {
  try {
    return c.json(
      await deleteProject(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        c.req.param("projectId") ?? "",
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

export { projects };
