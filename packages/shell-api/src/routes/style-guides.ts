import { Hono, type Context } from "hono";
import {
  zProjectStyleGuideInput,
  zProjectStyleGuideList,
  zProjectStyleGuideResponse,
  zThreadStyleGuideResponse,
  zWorkspaceStyleGuideBuildResponse,
  zWorkspaceStyleGuideInput,
  zWorkspaceStyleGuideResponse,
  zWorkspaceStyleGuideUrlInput,
} from "../contracts";
import { getThreadAccess } from "../db/threads";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv } from "../env";
import { ShellServiceError } from "../mcp/service/core";
import { notifyWorkspace } from "../workspace/notify";
import { buildBrandGuideFromUrl } from "../style-guides/from-url";
import {
  deleteProjectStyleGuide,
  deleteWorkspaceStyleGuide,
  getEffectiveStyleGuideForThread,
  getProjectStyleGuide,
  getWorkspaceStyleGuide,
  listProjectStyleGuides,
  listStyleGuideOverrides,
  setProjectStyleGuide,
  setWorkspaceStyleGuide,
  styleGuideAudit,
} from "../style-guides/service";

const styleGuides = new Hono<AppEnv>();

const requireProject = async (
  c: Context<AppEnv>,
  workspaceId: string,
  projectId: string,
  principalOnly: boolean,
) => {
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access || (principalOnly && access.role !== "principal")) return null;
  const project = await c.env.DB.prepare(
    "SELECT id FROM projects WHERE id = ? AND workspace_id = ?",
  )
    .bind(projectId, workspaceId)
    .first<{ id: string }>();
  if (!project) return null;
  return access;
};

styleGuides.get("/workspaces/:workspaceId/style-guides", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access || access.role !== "principal") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const guides = await listProjectStyleGuides(c.env, workspaceId);
  return c.json(zProjectStyleGuideList.parse({ styleGuides: guides }));
});

const workspaceResponse = async (c: Context<AppEnv>, workspaceId: string) =>
  zWorkspaceStyleGuideResponse.parse({
    styleGuide: await getWorkspaceStyleGuide(c.env, workspaceId),
    overrides: await listStyleGuideOverrides(c.env, workspaceId),
  });

styleGuides.get(
  "/workspaces/:workspaceId/projects/:projectId/style-guide",
  async c => {
    const workspaceId = c.req.param("workspaceId");
    const access = await requireProject(
      c,
      workspaceId,
      c.req.param("projectId"),
      false,
    );
    if (!access) return c.json({ error: "Not found" }, 404);
    const guide = await getProjectStyleGuide(c.env, c.req.param("projectId"));
    return c.json(zProjectStyleGuideResponse.parse({ styleGuide: guide }));
  },
);

styleGuides.put(
  "/workspaces/:workspaceId/projects/:projectId/style-guide",
  async c => {
    const workspaceId = c.req.param("workspaceId");
    const projectId = c.req.param("projectId");
    const access = await requireProject(c, workspaceId, projectId, true);
    if (!access) return c.json({ error: "Forbidden" }, 403);
    const parsed = zProjectStyleGuideInput.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) {
      return c.json({ error: "Invalid style guide" }, 400);
    }
    const guide = await setProjectStyleGuide(c.env, {
      workspaceId,
      projectId,
      content: parsed.data.content,
      name: parsed.data.name,
      updatedBy: c.get("userId"),
    });
    await styleGuideAudit(c.env, c.get("user"), {
      workspaceId,
      projectId,
      kind: "project.style_guide_updated",
      name: guide.name,
    });
    return c.json(zProjectStyleGuideResponse.parse({ styleGuide: guide }));
  },
);

styleGuides.delete(
  "/workspaces/:workspaceId/projects/:projectId/style-guide",
  async c => {
    const workspaceId = c.req.param("workspaceId");
    const projectId = c.req.param("projectId");
    const access = await requireProject(c, workspaceId, projectId, true);
    if (!access) return c.json({ error: "Forbidden" }, 403);
    await deleteProjectStyleGuide(c.env, projectId);
    await styleGuideAudit(c.env, c.get("user"), {
      workspaceId,
      projectId,
      kind: "project.style_guide_cleared",
    });
    return c.json({ styleGuide: null });
  },
);

const requireWorkspacePrincipal = async (
  c: Context<AppEnv>,
  workspaceId: string,
) => {
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access) return { status: 404, access: null } as const;
  if (access.role !== "principal") {
    return { status: 403, access: null } as const;
  }
  return { status: 200, access } as const;
};

styleGuides.get("/workspaces/:workspaceId/style-guide", async c => {
  c.header("Cache-Control", "private, no-store");
  const workspaceId = c.req.param("workspaceId");
  const auth = await requireWorkspacePrincipal(c, workspaceId);
  if (!auth.access) {
    return c.json(
      { error: auth.status === 404 ? "Not found" : "Forbidden" },
      auth.status,
    );
  }
  return c.json(await workspaceResponse(c, workspaceId));
});

styleGuides.post("/workspaces/:workspaceId/style-guide/from-url", async c => {
  const workspaceId = c.req.param("workspaceId");
  const auth = await requireWorkspacePrincipal(c, workspaceId);
  if (!auth.access) {
    return c.json(
      { error: auth.status === 404 ? "Not found" : "Forbidden" },
      auth.status,
    );
  }
  const parsed = zWorkspaceStyleGuideUrlInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) {
    return c.json({ error: "Enter a website URL" }, 400);
  }
  try {
    const guide = await buildBrandGuideFromUrl(parsed.data.url, fetch, {
      browser: c.env.BRAND_BROWSER,
      key: c.env.DEEPSEEK_API_KEY,
    });
    return c.json(zWorkspaceStyleGuideBuildResponse.parse(guide));
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not build a style guide from that website";
    return c.json({ error: message }, 422);
  }
});

styleGuides.put("/workspaces/:workspaceId/style-guide", async c => {
  const workspaceId = c.req.param("workspaceId");
  const auth = await requireWorkspacePrincipal(c, workspaceId);
  if (!auth.access) {
    return c.json(
      { error: auth.status === 404 ? "Not found" : "Forbidden" },
      auth.status,
    );
  }
  const parsed = zWorkspaceStyleGuideInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) {
    return c.json({ error: "Invalid style guide" }, 400);
  }
  try {
    const guide = await setWorkspaceStyleGuide(c.env, {
      workspaceId,
      content: parsed.data.content,
      name: parsed.data.name,
      revision: parsed.data.revision,
      updatedBy: c.get("userId"),
    });
    await styleGuideAudit(c.env, c.get("user"), {
      workspaceId,
      kind: "workspace.style_guide_updated",
      name: guide.name,
      revision: guide.revision,
    });
    await notifyWorkspace(c.env, workspaceId, { type: "workspace.refresh" });
    return c.json(
      zWorkspaceStyleGuideResponse.parse({
        styleGuide: guide,
        overrides: await listStyleGuideOverrides(c.env, workspaceId),
      }),
    );
  } catch (error) {
    if (error instanceof ShellServiceError && error.status === 409) {
      return c.json(
        {
          error: error.message,
          ...(await workspaceResponse(c, workspaceId)),
        },
        409,
      );
    }
    throw error;
  }
});

styleGuides.delete("/workspaces/:workspaceId/style-guide", async c => {
  const workspaceId = c.req.param("workspaceId");
  const auth = await requireWorkspacePrincipal(c, workspaceId);
  if (!auth.access) {
    return c.json(
      { error: auth.status === 404 ? "Not found" : "Forbidden" },
      auth.status,
    );
  }
  await deleteWorkspaceStyleGuide(c.env, workspaceId);
  await styleGuideAudit(c.env, c.get("user"), {
    workspaceId,
    kind: "workspace.style_guide_cleared",
  });
  await notifyWorkspace(c.env, workspaceId, { type: "workspace.refresh" });
  return c.json(
    zWorkspaceStyleGuideResponse.parse({
      styleGuide: null,
      overrides: await listStyleGuideOverrides(c.env, workspaceId),
    }),
  );
});

styleGuides.get("/threads/:threadId/style-guide", async c => {
  c.header("Cache-Control", "private, no-store");
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const effective = await getEffectiveStyleGuideForThread(
    c.env,
    access.thread.id,
  );
  if (!effective) {
    return c.json(
      zThreadStyleGuideResponse.parse({ source: "none", guide: null }),
    );
  }
  if (effective.source === "project") {
    const guide = effective.guide;
    return c.json(
      zThreadStyleGuideResponse.parse({
        source: "project",
        guide: {
          workspaceId: guide.workspaceId,
          projectId: guide.projectId,
          name: guide.name,
          content: guide.content,
          revision: 1,
          updatedAt: guide.updatedAt,
        },
      }),
    );
  }
  const guide = effective.guide;
  return c.json(
    zThreadStyleGuideResponse.parse({
      source: "workspace",
      guide: {
        workspaceId: guide.workspaceId,
        projectId: null,
        name: guide.name,
        content: guide.content,
        revision: guide.revision,
        updatedAt: guide.updatedAt,
      },
    }),
  );
});

export { styleGuides };
