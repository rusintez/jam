import { Hono, type Context } from "hono";
import type { AppEnv } from "../env";
import { listInvites, listTeammates } from "../mcp/service/read";
import { ShellServiceError } from "../mcp/service/core";

const team = new Hono<AppEnv>();

const fail = (c: Context<AppEnv>, error: unknown) => {
  if (error instanceof ShellServiceError) {
    return c.json({ error: error.message }, error.status === 403 ? 403 : 400);
  }
  if (error instanceof Error && error.message.includes("principal")) {
    return c.json({ error: error.message }, 403);
  }
  throw error;
};

team.get("/workspaces/:workspaceId/team", async c => {
  try {
    const actor = c.get("user");
    const workspaceId = c.req.param("workspaceId") ?? "";
    const [members, invites] = await Promise.all([
      listTeammates(c.env, actor, workspaceId),
      listInvites(c.env, actor, workspaceId),
    ]);
    return c.json({ members, invites });
  } catch (error) {
    return fail(c, error);
  }
});

export { team };
