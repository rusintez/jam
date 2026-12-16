import { Hono, type Context } from "hono";
import { zLinkResourceInput } from "../contracts";
import { getThreadAccess } from "../db/threads";
import type { AppEnv } from "../env";
import {
  linkResourceToThread,
  unlinkResourceFromThread,
} from "../mcp/service/manage-library";

const resources = new Hono<AppEnv>();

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
