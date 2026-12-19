import { Hono, type Context } from "hono";
import {
  zProjectStyleGuideInput,
  zProjectStyleGuideList,
  zProjectStyleGuideResponse,
} from "../contracts";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv } from "../env";
import {
  deleteProjectStyleGuide,
  getProjectStyleGuide,
  listProjectStyleGuides,
  setProjectStyleGuide,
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

export { styleGuides };
