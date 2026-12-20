import { Hono, type Context } from "hono";
import {
  zCreateResourceInput,
  zLinkResourceInput,
  zUpdateResourceInput,
} from "../contracts";
import { getThreadAccess } from "../db/threads";
import type { AppEnv } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import {
  archiveResource,
  createResource,
  getResourceDetail,
  linkResourceToThread,
  unlinkResourceFromThread,
  updateResource,
} from "../mcp/service/manage-library";

const resources = new Hono<AppEnv>();

const fail = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    const status =
      error.status === 401 ||
      error.status === 403 ||
      error.status === 404 ||
      error.status === 409
        ? error.status
        : 400;
    return c.json({ error: error.message }, status);
  }
  return c.json(
    {
      error:
        error instanceof Error ? error.message : "Could not update resource",
    },
    400,
  );
};

resources.post("/workspaces/:workspaceId/resources", async c => {
  const parsed = zCreateResourceInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid resource" }, 400);
  try {
    return c.json(
      await createResource(c.env, c.get("user"), {
        workspaceId: c.req.param("workspaceId") ?? "",
        kind: parsed.data.kind,
        name: parsed.data.name,
        config: parsed.data.config,
      }),
      201,
    );
  } catch (error) {
    return fail(c, error);
  }
});

resources.get("/workspaces/:workspaceId/resources/:resourceId", async c => {
  try {
    return c.json(
      await getResourceDetail(
        c.env,
        c.get("user"),
        c.req.param("workspaceId") ?? "",
        c.req.param("resourceId") ?? "",
      ),
    );
  } catch (error) {
    return fail(c, error);
  }
});

resources.patch("/workspaces/:workspaceId/resources/:resourceId", async c => {
  const parsed = zUpdateResourceInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid resource" }, 400);
  try {
    return c.json(
      await updateResource(c.env, c.get("user"), {
        workspaceId: c.req.param("workspaceId") ?? "",
        resourceId: c.req.param("resourceId") ?? "",
        name: parsed.data.name,
        config: parsed.data.config,
      }),
    );
  } catch (error) {
    return fail(c, error);
  }
});

resources.post(
  "/workspaces/:workspaceId/resources/:resourceId/archive",
  async c => {
    try {
      return c.json(
        await archiveResource(
          c.env,
          c.get("user"),
          c.req.param("workspaceId") ?? "",
          c.req.param("resourceId") ?? "",
        ),
      );
    } catch (error) {
      return fail(c, error);
    }
  },
);

const requirePrincipalThread = async (c: Context<AppEnv>, threadId: string) => {
  const access = await getThreadAccess(c.env.DB, c.get("userId"), threadId);
  if (!access || access.role !== "principal") return null;
  if (access.thread.kind !== "thread" || access.thread.read_only) return null;
  return access;
};

resources.post("/threads/:threadId/resources", async c => {
  const threadId = c.req.param("threadId");
  const access = await requirePrincipalThread(c, threadId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const parsed = zLinkResourceInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid resource" }, 400);
  try {
    const result = await linkResourceToThread(c.env, c.get("user"), {
      threadId,
      resourceId: parsed.data.resourceId,
      access: parsed.data.access,
    });
    return c.json(result);
  } catch (error) {
    return c.json(
      {
        error:
          error instanceof Error ? error.message : "Could not link resource",
      },
      400,
    );
  }
});

resources.delete("/threads/:threadId/resources/:resourceId", async c => {
  const threadId = c.req.param("threadId");
  const access = await requirePrincipalThread(c, threadId);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  try {
    const result = await unlinkResourceFromThread(
      c.env,
      c.get("user"),
      threadId,
      c.req.param("resourceId"),
    );
    return c.json(result);
  } catch (error) {
    return c.json(
      {
        error:
          error instanceof Error ? error.message : "Could not unlink resource",
      },
      400,
    );
  }
});

export { resources };
