import type { IArtifactAnchor, IArtifactCommentUpdate } from "../../contracts";
import type { Env } from "../../env";
import { announceArtifactComment } from "../../artifacts/comments";
import {
  createArtifactComment,
  deleteArtifactCascade,
  getArtifactById,
  getArtifactDetail,
  listArtifacts,
  renameArtifactRow,
  updateArtifactComment,
} from "../../artifacts/store";
import {
  fail,
  requireThread,
  requireWorkspace,
  writeAudit,
  type IMcpActor,
} from "./core";

export const listWorkspaceArtifactsTool = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  filters: { threadId?: string; projectId?: string; kind?: string } = {},
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  const artifacts = await listArtifacts(env, {
    workspaceId,
    userId: actor.id,
    principal: access.role === "principal",
    threadId: filters.threadId,
    projectId: filters.projectId,
    kind: filters.kind,
  });
  return { workspaceId, artifacts };
};

const requireArtifact = async (env: Env, artifactId: string) => {
  const row = await getArtifactById(env, artifactId);
  if (!row) return fail("Artifact not found", 404);
  return row;
};

export const getArtifactTool = async (
  env: Env,
  actor: IMcpActor,
  artifactId: string,
) => {
  const row = await requireArtifact(env, artifactId);
  const access = await requireThread(env, actor, row.thread_id);
  const detail = await getArtifactDetail(env, row);
  return { ...detail, role: access.role };
};

const requireArtifactManager = async (
  env: Env,
  actor: IMcpActor,
  artifactId: string,
) => {
  const row = await requireArtifact(env, artifactId);
  const access = await requireThread(env, actor, row.thread_id);
  if (access.role !== "principal" && row.created_by !== actor.id) {
    fail("Only the workspace principal or artifact creator can do that", 403);
  }
  return { row, access };
};

export const renameArtifactTool = async (
  env: Env,
  actor: IMcpActor,
  artifactId: string,
  title: string,
) => {
  const { row, access } = await requireArtifactManager(env, actor, artifactId);
  await renameArtifactRow(env, row.id, title);
  await writeAudit(env, actor, {
    workspaceId: row.workspace_id,
    accountId: access.workspace.account_id,
    threadId: row.thread_id,
    kind: "artifact.renamed",
    data: { artifactId: row.id, title },
  });
  return getArtifactDetail(env, { ...row, title });
};

export const deleteArtifactTool = async (
  env: Env,
  actor: IMcpActor,
  artifactId: string,
) => {
  const { row, access } = await requireArtifactManager(env, actor, artifactId);
  await deleteArtifactCascade(env, row.id);
  await writeAudit(env, actor, {
    workspaceId: row.workspace_id,
    accountId: access.workspace.account_id,
    threadId: row.thread_id,
    kind: "artifact.deleted",
    data: { artifactId: row.id, title: row.title },
  });
  return { deleted: true, artifactId: row.id };
};

export const createArtifactCommentTool = async (
  env: Env,
  actor: IMcpActor,
  input: {
    artifactId: string;
    body: string;
    parentId?: string;
    versionId?: string;
    anchor?: IArtifactAnchor;
  },
) => {
  const row = await requireArtifact(env, input.artifactId);
  const access = await requireThread(env, actor, row.thread_id);
  const comment = await createArtifactComment(env, {
    artifactId: row.id,
    workspaceId: row.workspace_id,
    threadId: row.thread_id,
    versionId: input.versionId ?? row.current_version_id ?? null,
    authorUserId: actor.id,
    body: input.body,
    parentId: input.parentId,
    anchor: input.anchor,
  });
  await writeAudit(env, actor, {
    workspaceId: row.workspace_id,
    accountId: access.workspace.account_id,
    threadId: row.thread_id,
    kind: "artifact.comment_created",
    data: { artifactId: row.id, commentId: comment.id },
  });
  await announceArtifactComment(env, {
    type: "artifact.comment.created",
    workspaceId: row.workspace_id,
    threadId: row.thread_id,
    artifactId: row.id,
    artifactTitle: row.title,
    comment,
  });
  return comment;
};

export const updateArtifactCommentTool = async (
  env: Env,
  actor: IMcpActor,
  artifactId: string,
  commentId: string,
  input: IArtifactCommentUpdate,
) => {
  const row = await requireArtifact(env, artifactId);
  const access = await requireThread(env, actor, row.thread_id);
  const result = await updateArtifactComment(env, {
    artifactId: row.id,
    commentId,
    status: input.status,
    actorUserId: actor.id,
    principal: access.role === "principal",
  });
  if ("error" in result) return fail(result.error, result.status);
  await writeAudit(env, actor, {
    workspaceId: row.workspace_id,
    accountId: access.workspace.account_id,
    threadId: row.thread_id,
    kind: "artifact.comment_updated",
    data: { artifactId: row.id, commentId },
  });
  await announceArtifactComment(env, {
    type: "artifact.comment.updated",
    workspaceId: row.workspace_id,
    threadId: row.thread_id,
    artifactId: row.id,
    artifactTitle: row.title,
    comment: result.comment,
  });
  return result.comment;
};
