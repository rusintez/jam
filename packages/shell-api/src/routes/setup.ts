import { Hono, type Context } from "hono";
import { zSetupPreferencesPatch, zWorkspaceSetup } from "../contracts";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv } from "../env";
import { loadWorkspaceSetup, saveWorkspaceSetup } from "../setup/service";

const setup = new Hono<AppEnv>();
const path = "/workspaces/:workspaceId/setup";

const requirePrincipal = async (c: Context<AppEnv>, workspaceId: string) => {
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access) {
    return { status: 403 as const, error: "Workspace access required" };
  }
  if (access.role !== "principal") {
    return { status: 403 as const, error: "Owner setup is principal-only" };
  }
  return { status: 200 as const };
};

setup.get(path, async c => {
  c.header("Cache-Control", "private, no-store");
  const workspaceId = c.req.param("workspaceId");
  const auth = await requirePrincipal(c, workspaceId);
  if (auth.status !== 200) return c.json({ error: auth.error }, auth.status);
  return c.json(
    zWorkspaceSetup.parse(
      await loadWorkspaceSetup(c.env, workspaceId, c.get("userId")),
    ),
  );
});

setup.patch(path, async c => {
  c.header("Cache-Control", "private, no-store");
  const workspaceId = c.req.param("workspaceId");
  const auth = await requirePrincipal(c, workspaceId);
  if (auth.status !== 200) return c.json({ error: auth.error }, auth.status);
  const parsed = zSetupPreferencesPatch.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid setup update" }, 400);
  try {
    const summary = await saveWorkspaceSetup(
      c.env,
      workspaceId,
      c.get("userId"),
      parsed.data,
    );
    return c.json(zWorkspaceSetup.parse(summary));
  } catch (error) {
    return c.json(
      {
        error: error instanceof Error ? error.message : "Could not save setup",
      },
      400,
    );
  }
});

export { setup };
