import { Hono } from "hono";
import { listWorkspaceAudit } from "../audit/service";
import type { AppEnv } from "../env";
import { ShellServiceError } from "../mcp/service/core";

const auditRoutes = new Hono<AppEnv>();

const AUDIT_ERROR_STATUS: Record<number, 403 | 404 | 400> = {
  403: 403,
  404: 404,
};

const optionalQuery = (value: string | undefined) => value?.trim() || undefined;

auditRoutes.get("/workspaces/:workspaceId/audit", async c => {
  try {
    const rawLimit = optionalQuery(c.req.query("limit"));
    const result = await listWorkspaceAudit(
      c.env,
      c.get("user"),
      c.req.param("workspaceId"),
      {
        limit: rawLimit === undefined ? undefined : Number(rawLimit),
        before: optionalQuery(c.req.query("before")),
        kind: optionalQuery(c.req.query("kind")),
        threadId: optionalQuery(c.req.query("threadId")),
        actorUserId: optionalQuery(c.req.query("actor")),
      },
    );
    return c.json(result);
  } catch (error) {
    if (error instanceof ShellServiceError) {
      return c.json(
        { error: error.message },
        AUDIT_ERROR_STATUS[error.status] ?? 400,
      );
    }
    throw error;
  }
});

export { auditRoutes };
