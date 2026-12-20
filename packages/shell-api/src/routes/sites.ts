import { Hono, type Context } from "hono";
import {
  zSiteInput,
  zSiteUpdateInput,
  type ISiteInput,
  type ISiteUpdateInput,
} from "../contracts";
import { getThreadAccess } from "../db/threads";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv, Env } from "../env";
import {
  listThreadSandboxRows,
  listWorkspaceSandboxRows,
} from "../sandboxes/store";
import {
  getSiteById,
  getSiteRowById,
  listSites,
  type ISiteRow,
} from "../sites/store";
import { archiveSite, createSite, updateSite } from "../sites/service";

const sites = new Hono<AppEnv>();

const parseBody = async <T>(
  c: Context<AppEnv>,
  schema: {
    safeParse: (
      value: unknown,
    ) => { success: true; data: T } | { success: false };
  },
) => {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
};

const requireWorkspace = async (
  c: Context<AppEnv>,
  workspaceId: string,
  principalOnly: boolean,
) => {
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access || (principalOnly && access.role !== "principal")) return null;
  return access;
};

const resolveThreadSite = async (
  env: Env,
  threadId: string,
  sandboxId: string | undefined,
) => {
  const thread = await env.DB.prepare(
    "SELECT id, workspace_id, project_id FROM threads WHERE id = ?",
  )
    .bind(threadId)
    .first<{ id: string; workspace_id: string; project_id: string | null }>();
  if (!thread) throw new Error("Thread not found");
  const linked = await listThreadSandboxRows(env.DB, thread.id);
  if (sandboxId) {
    if (!linked.some(row => row.id === sandboxId)) {
      throw new Error("Sandbox is not linked to this thread");
    }
    return { thread, sandboxId };
  }
  const sandbox = linked.find(row => row.isDefault) ?? linked[0];
  if (!sandbox) throw new Error("Link a workspace to this thread first");
  return { thread, sandboxId: sandbox.id };
};

const resolveSandbox = async (
  env: Env,
  workspaceId: string,
  input: ISiteInput,
) => {
  if (input.threadId) {
    const resolved = await resolveThreadSite(
      env,
      input.threadId,
      input.sandboxId,
    );
    if (resolved.thread.workspace_id !== workspaceId) {
      throw new Error("Thread not found");
    }
    return resolved;
  }
  if (!input.sandboxId) throw new Error("sandboxId or threadId is required");
  const rows = await listWorkspaceSandboxRows(env.DB, workspaceId);
  if (!rows.some(row => row.id === input.sandboxId)) {
    throw new Error("Workspace not found");
  }
  return { thread: null, sandboxId: input.sandboxId };
};

const actorOf = (c: Context<AppEnv>) => {
  const user = c.get("user");
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    picture: user.picture,
  };
};

const createSiteFromRoute = async (
  c: Context<AppEnv>,
  workspaceId: string,
  input: ISiteInput,
) => {
  const resolved = await resolveSandbox(c.env, workspaceId, input);
  const site = await createSite(c.env, {
    workspaceId,
    projectId: resolved.thread?.project_id ?? null,
    threadId: resolved.thread?.id ?? null,
    sandboxId: resolved.sandboxId,
    body: input,
    actor: actorOf(c),
  });
  return { site };
};

sites.get("/workspaces/:workspaceId/sites", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requireWorkspace(c, workspaceId, false);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  return c.json(
    await listSites(c.env, {
      workspaceId,
      userId: c.get("userId"),
      principal: access.role === "principal",
      threadId: c.req.query("threadId") || undefined,
    }),
  );
});

sites.get("/threads/:threadId/sites", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  return c.json(
    await listSites(c.env, {
      workspaceId: access.thread.workspace_id,
      userId: c.get("userId"),
      principal: access.role === "principal",
      threadId: access.thread.id,
    }),
  );
});

sites.post("/workspaces/:workspaceId/sites", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await requireWorkspace(c, workspaceId, true);
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const input = await parseBody<ISiteInput>(c, zSiteInput);
  if (!input) return c.json({ error: "Invalid site" }, 400);
  try {
    return c.json(await createSiteFromRoute(c, workspaceId, input), {
      status: 201,
    });
  } catch (error) {
    return c.json(
      {
        error: error instanceof Error ? error.message : "Could not create site",
      },
      400,
    );
  }
});

const siteAccess = async (
  c: Context<AppEnv>,
  row: ISiteRow,
  requireWrite: boolean,
) => {
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    row.workspace_id,
  );
  if (!access) return false;
  if (access.role === "principal") return true;
  if (requireWrite) return row.created_by === c.get("userId");
  if (!row.thread_id) return false;
  const threadAccess = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    row.thread_id,
  );
  return Boolean(threadAccess);
};

sites.get("/sites/:siteId", async c => {
  const row = await getSiteRowById(c.env, c.req.param("siteId"));
  if (!row) return c.json({ error: "Site not found" }, 404);
  if (!(await siteAccess(c, row, false))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  return c.json({ site: await getSiteById(c.env, row.id) });
});

sites.patch("/sites/:siteId", async c => {
  const row = await getSiteRowById(c.env, c.req.param("siteId"));
  if (!row) return c.json({ error: "Site not found" }, 404);
  if (!(await siteAccess(c, row, true))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const input = await parseBody<ISiteUpdateInput>(c, zSiteUpdateInput);
  if (!input) return c.json({ error: "Invalid site update" }, 400);
  try {
    const site = await updateSite(c.env, {
      site: row,
      body: input,
      actor: actorOf(c),
    });
    return c.json({ site });
  } catch (error) {
    return c.json(
      {
        error: error instanceof Error ? error.message : "Could not update site",
      },
      400,
    );
  }
});

sites.post("/sites/:siteId/archive", async c => {
  const row = await getSiteRowById(c.env, c.req.param("siteId"));
  if (!row) return c.json({ error: "Site not found" }, 404);
  if (!(await siteAccess(c, row, true))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  await archiveSite(c.env, {
    site: row,
    actor: actorOf(c),
  });
  return c.json({ archived: true, siteId: row.id });
});

export { sites };
