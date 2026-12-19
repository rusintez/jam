import type { IFileArtifactResult } from "../contracts";
import type { Env } from "../env";
import type { IThreadFileRow } from "../files/store";

export const isMarkdownFile = (file: Pick<IThreadFileRow, "name" | "mime">) =>
  /\.(md|markdown)$/i.test(file.name) ||
  file.mime.toLowerCase().includes("markdown");

const existingFileArtifact = (env: Env, artifactId: string, threadId: string) =>
  env.DB.prepare(
    `SELECT id, thread_id, title, current_version_id
     FROM artifacts WHERE id = ?`,
  )
    .bind(artifactId)
    .first<{
      id: string;
      thread_id: string;
      title: string;
      current_version_id: string | null;
    }>()
    .then(row => {
      if (row && row.thread_id !== threadId) {
        throw new Error("Artifact belongs to another thread");
      }
      return row;
    });

const threadProjectId = async (env: Env, threadId: string) => {
  const row = await env.DB.prepare(
    "SELECT project_id FROM threads WHERE id = ?",
  )
    .bind(threadId)
    .first<{ project_id: string | null }>();
  if (!row) throw new Error("Thread not found");
  return row.project_id;
};

type IInsertFileArtifact = {
  artifactId: string;
  file: IThreadFileRow;
  versionId: string;
  r2Prefix: string;
  sizeBytes: number;
  projectId: string | null;
  createdBy: string;
  title: string;
  now: number;
};

const insertArtifactRow = (env: Env, input: IInsertFileArtifact) =>
  env.DB.prepare(
    `INSERT OR IGNORE INTO artifacts
      (id, workspace_id, project_id, thread_id, kind, title,
       current_version_id, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'doc', ?, ?, ?, ?, ?)`,
  )
    .bind(
      input.artifactId,
      input.file.workspace_id,
      input.projectId,
      input.file.thread_id,
      input.title,
      input.versionId,
      input.createdBy,
      input.now,
      input.now,
    )
    .run();

const insertVersionRow = (env: Env, input: IInsertFileArtifact) =>
  env.DB.prepare(
    `INSERT INTO artifact_versions
      (id, artifact_id, workspace_id, thread_id, entry_path, file_count,
       size_bytes, r2_prefix, created_by, created_at)
     VALUES (?, ?, ?, ?, 'index.md', 1, ?, ?, ?, ?)`,
  )
    .bind(
      input.versionId,
      input.artifactId,
      input.file.workspace_id,
      input.file.thread_id,
      input.sizeBytes,
      input.r2Prefix,
      input.createdBy,
      input.now,
    )
    .run();

const insertFileArtifact = async (env: Env, input: IInsertFileArtifact) => {
  await insertArtifactRow(env, input);
  await insertVersionRow(env, input);
  await env.DB.prepare(
    "UPDATE artifacts SET current_version_id = ?, updated_at = ? WHERE id = ?",
  )
    .bind(input.versionId, input.now, input.artifactId)
    .run();
};

const ensureExistingArtifact = async (
  env: Env,
  artifactId: string,
  threadId: string,
): Promise<IFileArtifactResult | null> => {
  const existing = await existingFileArtifact(env, artifactId, threadId);
  if (!existing?.current_version_id) return null;
  return {
    artifactId,
    versionId: existing.current_version_id,
    title: existing.title,
  };
};

export const ensureMarkdownFileArtifact = async (
  env: Env,
  file: IThreadFileRow,
  createdBy: string,
): Promise<IFileArtifactResult> => {
  const artifactId = `art-${file.id}`;
  const existing = await ensureExistingArtifact(
    env,
    artifactId,
    file.thread_id,
  );
  if (existing) return existing;
  const object = await env.BUCKET.get(file.r2_key);
  if (!object) throw new Error("File content not found");
  const content = await object.arrayBuffer();
  const versionId = `ver-${crypto.randomUUID()}`;
  const r2Prefix = `artifacts/${file.workspace_id}/${artifactId}/${versionId}`;
  await env.BUCKET.put(`${r2Prefix}/index.md`, content);
  try {
    await insertFileArtifact(env, {
      artifactId,
      file,
      versionId,
      r2Prefix,
      sizeBytes: content.byteLength,
      projectId: await threadProjectId(env, file.thread_id),
      createdBy,
      title: file.name,
      now: Date.now(),
    });
  } catch (error) {
    await env.BUCKET.delete(`${r2Prefix}/index.md`).catch(() => undefined);
    throw error;
  }
  return { artifactId, versionId, title: file.name };
};
