import { Hono, type Context } from "hono";
import {
  zProjectCreateInput,
  zProjectReorderInput,
  zProjectUpdateInput,
} from "../contracts";
import type { AppEnv } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import {
  archiveProject,
  createProject,
  reorderProjects,
  updateProject,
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
    const parsed = zProjectCreateInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ error: "Invalid project" }, 400);
    return c.json(
      await createProject(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        parsed.data,
      ),
      201,
    );
  } catch (error) {
    return fail(c, error);
  }
});

projects.patch("/workspaces/:workspaceId/projects/:projectId", async c => {
  try {
    const parsed = zProjectUpdateInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ error: "Invalid project" }, 400);
    return c.json(
      await updateProject(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        c.req.param("projectId") ?? "",
        parsed.data,
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

projects.post("/workspaces/:workspaceId/projects/reorder", async c => {
  try {
    const parsed = zProjectReorderInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ error: "Invalid project order" }, 400);
    return c.json(
      await reorderProjects(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        parsed.data,
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

projects.post(
  "/workspaces/:workspaceId/projects/:projectId/archive",
  async c => {
    try {
      return c.json(
        await archiveProject(
          c.env,
          c.get("user"),
          c.req.param("workspaceId") ?? "",
          c.req.param("projectId") ?? "",
        ),
      );
    } catch (error) {
      return fail(c, error);
    }
  },
);

export { projects };
