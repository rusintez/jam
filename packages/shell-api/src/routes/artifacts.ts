import { Hono, type Context } from "hono";
import {
  zArtifactCommentInput,
  zArtifactCommentUpdate,
  zArtifactRenameInput,
} from "../contracts";
import { getThreadAccess } from "../db/threads";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv } from "../env";
import { announceArtifactComment } from "../artifacts/comments";
import { dispatchCommentAgent } from "../artifacts/agent-comments";
import { shouldSendCommentToAgent, tagCommentForAgent } from "../contracts";
import { writeAudit } from "../mcp/service/core";
import {
  archiveArtifactRow,
  createArtifactComment,
  getArtifactById,
  getArtifactDetail,
  listArtifacts,
  renameArtifactRow,
  updateArtifactComment,
} from "../artifacts/store";

const artifacts = new Hono<AppEnv>();

const audit = async (
  c: Context<AppEnv>,
  workspaceId: string,
  threadId: string | null,
  kind: string,
  data: Record<string, unknown>,
) => {
  const workspace = await c.env.DB.prepare(
    "SELECT account_id FROM workspaces WHERE id = ?",
  )
    .bind(workspaceId)
    .first<{ account_id: string }>();
  await writeAudit(c.env, c.get("user"), {
    workspaceId,
    accountId: workspace?.account_id ?? null,
    threadId,
    kind,
    data,
  });
};

const artifactAccess = async (c: Context<AppEnv>, artifactId: string) => {
  const row = await getArtifactById(c.env, artifactId);
  if (!row) return { error: c.json({ error: "Artifact not found" }, 404) };
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    row.thread_id,
  );
  if (!access) return { error: c.json({ error: "Forbidden" }, 403) };
  return { row, access };
};

artifacts.get("/workspaces/:workspaceId/artifacts", async c => {
  const workspaceId = c.req.param("workspaceId");
  const access = await getWorkspaceAccess(
    c.env.DB,
    c.get("userId"),
    workspaceId,
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const items = await listArtifacts(c.env, {
    workspaceId,
    userId: c.get("userId"),
    principal: access.role === "principal",
    threadId: c.req.query("threadId") || undefined,
    projectId: c.req.query("projectId") || undefined,
    kind: c.req.query("kind") || undefined,
  });
  const query = (c.req.query("q") ?? "").trim().toLowerCase();
  const filtered = query
    ? items.filter(item =>
        [item.title, item.threadTitle, item.creatorName, item.kind]
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
    : items;
  return c.json({ artifacts: filtered });
});

artifacts.get("/threads/:threadId/artifacts", async c => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId"),
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const items = await listArtifacts(c.env, {
    workspaceId: access.thread.workspace_id,
    userId: c.get("userId"),
    principal: access.role === "principal",
    threadId: access.thread.id,
  });
  return c.json({ artifacts: items });
});

artifacts.get("/artifacts/:artifactId", async c => {
  const found = await artifactAccess(c, c.req.param("artifactId"));
  if ("error" in found) return found.error;
  return c.json(await getArtifactDetail(c.env, found.row));
});

artifacts.post("/artifacts/:artifactId/comments", async c => {
  const found = await artifactAccess(c, c.req.param("artifactId"));
  if ("error" in found) return found.error;
  const parsed = zArtifactCommentInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid comment" }, 400);
  const { row } = found;
  const sendToAgent = shouldSendCommentToAgent(parsed.data);
  const body = parsed.data.sendToAgent
    ? tagCommentForAgent(parsed.data.body)
    : parsed.data.body;
  const comment = await createArtifactComment(c.env, {
    artifactId: row.id,
    workspaceId: row.workspace_id,
    threadId: row.thread_id,
    versionId: parsed.data.versionId ?? row.current_version_id ?? null,
    authorUserId: c.get("userId"),
    body,
    parentId: parsed.data.parentId,
    anchor: parsed.data.anchor,
  });
  await audit(c, row.workspace_id, row.thread_id, "artifact.comment_created", {
    artifactId: row.id,
    commentId: comment.id,
  });
  await announceArtifactComment(c.env, {
    type: "artifact.comment.created",
    workspaceId: row.workspace_id,
    threadId: row.thread_id,
    artifactId: row.id,
    artifactTitle: row.title,
    comment,
  });
  if (sendToAgent && !found.access.thread.read_only) {
    const user = c.get("user");
    await dispatchCommentAgent(c.env, {
      artifact: row,
      comment,
      actor: { id: user.id, name: user.name, picture: user.picture },
      principal: found.access.role === "principal",
    }).catch(error => console.error("comment agent trigger failed", error));
  }
  return c.json(comment, { status: 201 });
});

artifacts.patch("/artifacts/:artifactId/comments/:commentId", async c => {
  const found = await artifactAccess(c, c.req.param("artifactId"));
  if ("error" in found) return found.error;
  const parsed = zArtifactCommentUpdate.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid comment update" }, 400);
  const result = await updateArtifactComment(c.env, {
    artifactId: found.row.id,
    commentId: c.req.param("commentId"),
    status: parsed.data.status,
    actorUserId: c.get("userId"),
    principal: found.access.role === "principal",
  });
  if ("error" in result) {
    return c.json({ error: result.error }, result.status as 403 | 404);
  }
  await audit(
    c,
    found.row.workspace_id,
    found.row.thread_id,
    "artifact.comment_updated",
    { artifactId: found.row.id, commentId: c.req.param("commentId") },
  );
  await announceArtifactComment(c.env, {
    type: "artifact.comment.updated",
    workspaceId: found.row.workspace_id,
    threadId: found.row.thread_id,
    artifactId: found.row.id,
    artifactTitle: found.row.title,
    comment: result.comment,
  });
  return c.json(result.comment);
});

artifacts.patch("/artifacts/:artifactId", async c => {
  const found = await artifactAccess(c, c.req.param("artifactId"));
  if ("error" in found) return found.error;
  const { row, access } = found;
  if (access.role !== "principal" && row.created_by !== c.get("userId")) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const parsed = zArtifactRenameInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid title" }, 400);
  await renameArtifactRow(c.env, row.id, parsed.data.title);
  await audit(c, row.workspace_id, row.thread_id, "artifact.renamed", {
    artifactId: row.id,
    title: parsed.data.title,
  });
  return c.json(
    await getArtifactDetail(c.env, { ...row, title: parsed.data.title }),
  );
});

artifacts.post("/artifacts/:artifactId/archive", async c => {
  const found = await artifactAccess(c, c.req.param("artifactId"));
  if ("error" in found) return found.error;
  const { row, access } = found;
  if (access.role !== "principal" && row.created_by !== c.get("userId")) {
    return c.json({ error: "Forbidden" }, 403);
  }
  await archiveArtifactRow(c.env, row.id);
  await audit(c, row.workspace_id, row.thread_id, "artifact.archived", {
    artifactId: row.id,
    title: row.title,
  });
  return c.json({ archived: true, artifactId: row.id });
});

export { artifacts };
