import { AGENT_AUTHOR_NAME } from "../contracts";
import type {
  IArtifactAnchor,
  IArtifactComment,
  IArtifactDetail,
  IArtifactType,
  IArtifactSummary,
  IArtifactVersion,
} from "../contracts";
import type { Env } from "../env";
import { artifactPreviewUrl } from "./config";

type IArtifactJoinedRow = {
  id: string;
  workspace_id: string;
  project_id: string | null;
  thread_id: string;
  thread_title: string;
  project_name: string | null;
  kind: string;
  title: string;
  current_version_id: string | null;
  created_by: string;
  creator_name: string | null;
  created_at: number;
  updated_at: number;
  comment_count: number;
  open_comment_count: number;
  version_count: number;
};

type IVersionRow = {
  id: string;
  artifact_id: string;
  workspace_id: string;
  thread_id: string;
  entry_path: string;
  file_count: number;
  size_bytes: number;
  r2_prefix: string;
  created_by: string;
  created_at: number;
};

type ICommentRow = {
  id: string;
  artifact_id: string;
  version_id: string | null;
  thread_id: string;
  parent_id: string | null;
  author_user_id: string;
  author_name: string | null;
  body: string;
  anchor_json: string;
  status: string;
  created_at: number;
  updated_at: number;
};

export const parseAnchor = (json: string): IArtifactAnchor => {
  try {
    return JSON.parse(json) as IArtifactAnchor;
  } catch {
    return {};
  }
};

const commentAuthorName = (row: ICommentRow) =>
  row.author_name ??
  (row.author_user_id.startsWith("agent-") ? AGENT_AUTHOR_NAME : "Teammate");

const toComment = (row: ICommentRow): IArtifactComment => ({
  id: row.id,
  artifactId: row.artifact_id,
  versionId: row.version_id,
  threadId: row.thread_id,
  parentId: row.parent_id,
  authorUserId: row.author_user_id,
  authorName: commentAuthorName(row),
  body: row.body,
  anchor: parseAnchor(row.anchor_json),
  status: row.status === "resolved" ? "resolved" : "open",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const summarySelect = `
  SELECT a.id, a.workspace_id, a.project_id, a.thread_id,
         t.title AS thread_title, p.name AS project_name,
         a.kind, a.title, a.current_version_id,
         a.created_by, u.name AS creator_name, a.created_at, a.updated_at,
         (SELECT COUNT(*) FROM artifact_comments c WHERE c.artifact_id = a.id) AS comment_count,
         (SELECT COUNT(*) FROM artifact_comments c WHERE c.artifact_id = a.id AND c.status = 'open') AS open_comment_count,
         (SELECT COUNT(*) FROM artifact_versions v WHERE v.artifact_id = a.id) AS version_count
  FROM artifacts a
  JOIN threads t ON t.id = a.thread_id
  LEFT JOIN projects p ON p.id = a.project_id
  LEFT JOIN users u ON u.id = a.created_by`;

const toSummary = (env: Env, row: IArtifactJoinedRow): IArtifactSummary => ({
  id: row.id,
  workspaceId: row.workspace_id,
  projectId: row.project_id,
  threadId: row.thread_id,
  threadTitle: row.thread_title,
  projectName: row.project_name,
  kind: row.kind as IArtifactType,
  title: row.title,
  currentVersionId: row.current_version_id,
  previewUrl: null,
  createdBy: row.created_by,
  creatorName: row.creator_name ?? "Teammate",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  commentCount: Number(row.comment_count),
  openCommentCount: Number(row.open_comment_count),
  versionCount: Number(row.version_count),
});

const previewForCurrent = async (
  env: Env,
  artifactId: string,
  versionId: string | null,
) => {
  if (!versionId) return null;
  const version = await env.DB.prepare(
    "SELECT entry_path FROM artifact_versions WHERE id = ? AND artifact_id = ?",
  )
    .bind(versionId, artifactId)
    .first<{ entry_path: string }>();
  if (!version) return null;
  return artifactPreviewUrl(env, artifactId, versionId, version.entry_path);
};

export const listArtifacts = async (
  env: Env,
  input: {
    workspaceId: string;
    userId: string;
    principal: boolean;
    threadId?: string;
    projectId?: string;
    kind?: string;
  },
): Promise<IArtifactSummary[]> => {
  const clauses = ["a.workspace_id = ?"];
  const binds: unknown[] = [input.workspaceId];
  if (!input.principal) {
    clauses.push(
      "EXISTS (SELECT 1 FROM thread_members tm WHERE tm.thread_id = a.thread_id AND tm.user_id = ?)",
    );
    binds.push(input.userId);
  }
  if (input.threadId) {
    clauses.push("a.thread_id = ?");
    binds.push(input.threadId);
  }
  if (input.projectId) {
    clauses.push("a.project_id = ?");
    binds.push(input.projectId);
  }
  if (input.kind) {
    clauses.push("a.kind = ?");
    binds.push(input.kind);
  }
  const rows = await env.DB.prepare(
    `${summarySelect} WHERE ${clauses.join(" AND ")} ORDER BY a.updated_at DESC LIMIT 200`,
  )
    .bind(...binds)
    .all<IArtifactJoinedRow>();
  const summaries = await Promise.all(
    rows.results.map(async row => ({
      ...toSummary(env, row),
      previewUrl: await previewForCurrent(env, row.id, row.current_version_id),
    })),
  );
  return summaries;
};

export const getArtifactForThread = async (
  env: Env,
  threadId: string,
  artifactId: string,
) =>
  env.DB.prepare(`${summarySelect} WHERE a.thread_id = ? AND a.id = ?`)
    .bind(threadId, artifactId)
    .first<IArtifactJoinedRow>();

export const getArtifactById = async (env: Env, artifactId: string) =>
  env.DB.prepare(`${summarySelect} WHERE a.id = ?`)
    .bind(artifactId)
    .first<IArtifactJoinedRow>();

const listVersions = async (
  env: Env,
  artifactId: string,
): Promise<IArtifactVersion[]> => {
  const rows = await env.DB.prepare(
    `SELECT * FROM artifact_versions WHERE artifact_id = ? ORDER BY created_at DESC`,
  )
    .bind(artifactId)
    .all<IVersionRow>();
  return rows.results.map(row => ({
    id: row.id,
    entryPath: row.entry_path,
    fileCount: row.file_count,
    sizeBytes: row.size_bytes,
    previewUrl: artifactPreviewUrl(
      env,
      row.artifact_id,
      row.id,
      row.entry_path,
    ),
    createdBy: row.created_by,
    createdAt: row.created_at,
  }));
};

export const listArtifactComments = async (
  env: Env,
  artifactId: string,
): Promise<IArtifactComment[]> => {
  const rows = await env.DB.prepare(
    `SELECT c.*, u.name AS author_name
     FROM artifact_comments c LEFT JOIN users u ON u.id = c.author_user_id
     WHERE c.artifact_id = ? ORDER BY c.created_at ASC`,
  )
    .bind(artifactId)
    .all<ICommentRow>();
  return rows.results.map(toComment);
};

export const getArtifactDetail = async (
  env: Env,
  row: IArtifactJoinedRow,
): Promise<IArtifactDetail> => {
  const artifact: IArtifactSummary = {
    ...toSummary(env, row),
    previewUrl: await previewForCurrent(env, row.id, row.current_version_id),
  };
  const [versions, comments] = await Promise.all([
    listVersions(env, row.id),
    listArtifactComments(env, row.id),
  ]);
  return { artifact, versions, comments };
};

export const createArtifactComment = async (
  env: Env,
  input: {
    artifactId: string;
    workspaceId: string;
    threadId: string;
    versionId: string | null;
    authorUserId: string;
    body: string;
    parentId?: string;
    anchor?: IArtifactAnchor;
  },
): Promise<IArtifactComment> => {
  const id = `cmt-${crypto.randomUUID()}`;
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO artifact_comments
      (id, artifact_id, version_id, workspace_id, thread_id, parent_id,
       author_user_id, body, anchor_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
  )
    .bind(
      id,
      input.artifactId,
      input.versionId,
      input.workspaceId,
      input.threadId,
      input.parentId ?? null,
      input.authorUserId,
      input.body,
      JSON.stringify(input.anchor ?? {}),
      now,
      now,
    )
    .run();
  const row = await env.DB.prepare(
    `SELECT c.*, u.name AS author_name
     FROM artifact_comments c LEFT JOIN users u ON u.id = c.author_user_id
     WHERE c.id = ?`,
  )
    .bind(id)
    .first<ICommentRow>();
  return toComment(row!);
};

export const updateArtifactCommentBody = async (
  env: Env,
  input: {
    artifactId: string;
    commentId: string;
    authorUserId?: string;
    body: string;
  },
): Promise<IArtifactComment | null> => {
  const now = Date.now();
  const result = input.authorUserId
    ? await env.DB.prepare(
        `UPDATE artifact_comments SET body = ?, updated_at = ?
         WHERE artifact_id = ? AND id = ? AND author_user_id = ?`,
      )
        .bind(
          input.body,
          now,
          input.artifactId,
          input.commentId,
          input.authorUserId,
        )
        .run()
    : await env.DB.prepare(
        `UPDATE artifact_comments SET body = ?, updated_at = ?
         WHERE artifact_id = ? AND id = ?`,
      )
        .bind(input.body, now, input.artifactId, input.commentId)
        .run();
  if (result.meta.changes === 0) return null;
  return getArtifactCommentById(env, input.commentId);
};

export const updateArtifactComment = async (
  env: Env,
  input: {
    artifactId: string;
    commentId: string;
    status: "open" | "resolved";
    actorUserId: string;
    principal: boolean;
  },
): Promise<
  { comment: IArtifactComment } | { error: string; status: number }
> => {
  const existing = await env.DB.prepare(
    `SELECT c.*, u.name AS author_name
     FROM artifact_comments c LEFT JOIN users u ON u.id = c.author_user_id
     WHERE c.artifact_id = ? AND c.id = ?`,
  )
    .bind(input.artifactId, input.commentId)
    .first<ICommentRow>();
  if (!existing) return { error: "Comment not found", status: 404 };
  if (!input.principal && existing.author_user_id !== input.actorUserId) {
    return { error: "Forbidden", status: 403 };
  }
  await env.DB.prepare(
    "UPDATE artifact_comments SET status = ?, updated_at = ? WHERE id = ?",
  )
    .bind(input.status, Date.now(), input.commentId)
    .run();
  return {
    comment: toComment({
      ...existing,
      status: input.status,
      updated_at: Date.now(),
    }),
  };
};

export const renameArtifactRow = async (
  env: Env,
  artifactId: string,
  title: string,
) => {
  await env.DB.prepare(
    "UPDATE artifacts SET title = ?, updated_at = ? WHERE id = ?",
  )
    .bind(title, Date.now(), artifactId)
    .run();
};

export const deleteArtifactRow = async (env: Env, artifactId: string) => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM artifact_comments WHERE artifact_id = ?").bind(
      artifactId,
    ),
    env.DB.prepare("DELETE FROM artifact_versions WHERE artifact_id = ?").bind(
      artifactId,
    ),
    env.DB.prepare("DELETE FROM artifacts WHERE id = ?").bind(artifactId),
  ]);
};

export const listArtifactVersionRows = async (env: Env, artifactId: string) =>
  (
    await env.DB.prepare(
      "SELECT * FROM artifact_versions WHERE artifact_id = ?",
    )
      .bind(artifactId)
      .all<IVersionRow>()
  ).results;

export const findArtifactByThreadTitle = async (
  env: Env,
  threadId: string,
  title: string,
) =>
  env.DB.prepare(
    `SELECT * FROM artifacts
     WHERE thread_id = ? AND lower(title) = lower(?) ORDER BY updated_at DESC LIMIT 1`,
  )
    .bind(threadId, title)
    .first<{
      id: string;
      workspace_id: string;
      project_id: string | null;
      thread_id: string;
      kind: string;
      title: string;
      current_version_id: string | null;
      created_by: string;
      created_at: number;
      updated_at: number;
    }>();

export const getArtifactCommentById = async (
  env: Env,
  commentId: string,
): Promise<IArtifactComment | null> => {
  const row = await env.DB.prepare(
    `SELECT c.*, u.name AS author_name
     FROM artifact_comments c LEFT JOIN users u ON u.id = c.author_user_id
     WHERE c.id = ?`,
  )
    .bind(commentId)
    .first<ICommentRow>();
  return row ? toComment(row) : null;
};

export const deleteArtifactCascade = async (env: Env, artifactId: string) => {
  const versions = await listArtifactVersionRows(env, artifactId);
  for (const version of versions) {
    const listed = await env.BUCKET.list({ prefix: `${version.r2_prefix}/` });
    if (listed.objects.length > 0) {
      await env.BUCKET.delete(listed.objects.map(object => object.key));
    }
  }
  await deleteArtifactRow(env, artifactId);
};

export type { IArtifactJoinedRow, IVersionRow, ICommentRow };
export { toSummary, previewForCurrent };
