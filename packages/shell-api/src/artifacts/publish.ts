import type { IArtifactType } from "../contracts";
import type { Env } from "../env";
import { writeAudit } from "../mcp/service/core";
import {
  ensureSandbox,
  execInSandbox,
  readSandboxFile,
} from "../sandboxes/client";
import { listThreadSandboxRows } from "../sandboxes/store";
import { classifyArtifact } from "./classify";
import { artifactPreviewUrl } from "./config";
import { findArtifactByThreadTitle } from "./store";

const MAX_FILES = 100;
const MAX_BYTES = 8 * 1024 * 1024;

const normalizeDir = (raw: string | undefined) => {
  const value = (raw ?? "site").trim() || "site";
  const relative = value.startsWith("/workspace/")
    ? value.slice("/workspace/".length)
    : value.replace(/^\/+/, "");
  const parts = relative.split("/").filter(part => part && part !== ".");
  if (parts.some(part => part === ".." || part.includes("'"))) {
    throw new Error("Artifact paths must stay under /workspace");
  }
  return parts.length > 0 ? `/workspace/${parts.join("/")}` : "/workspace";
};

const cleanEntry = (entry: string | undefined) => {
  const value = (entry ?? "index.html").trim().replace(/^\/+/, "");
  if (!value || value.includes("..")) return "index.html";
  return value;
};

const listFiles = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
  dir: string,
) => {
  const command = `find '${dir}' -maxdepth 5 -type f -not -path '*/node_modules/*' -not -path '*/.git/*' -printf '%P\\t%s\\n' 2>/dev/null | sort | head -n ${MAX_FILES + 1}`;
  const result = await execInSandbox(env, workspaceId, sandboxId, command, {
    cwd: "/workspace",
    timeoutMs: 30_000,
  });
  const lines = result.stdout.split("\n").filter(Boolean);
  if (lines.length > MAX_FILES) {
    throw new Error(`Too many files in ${dir} (limit ${MAX_FILES})`);
  }
  return lines
    .map(line => {
      const [relative, rawSize] = line.split("\t");
      return { relative: relative ?? "", size: Number(rawSize) || 0 };
    })
    .filter(file => file.relative);
};

const validateFiles = (
  files: Array<{ relative: string; size: number }>,
  dir: string,
  entryPath: string,
) => {
  if (files.length === 0) {
    throw new Error(`No files found at ${dir}. Create index.html first.`);
  }
  const sizeBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (sizeBytes > MAX_BYTES)
    throw new Error("Artifact files exceed 8 MB limit");
  if (!files.some(file => file.relative === entryPath)) {
    throw new Error(`Entry file ${entryPath} was not found in ${dir}`);
  }
  return { fileCount: files.length, sizeBytes };
};

const sandboxForThread = async (env: Env, threadId: string) => {
  const rows = await listThreadSandboxRows(env.DB, threadId);
  const sandbox = rows.find(row => row.isDefault) ?? rows[0];
  if (!sandbox) {
    throw new Error(
      "No workspace is linked to this thread. Link a workspace before publishing.",
    );
  }
  await ensureSandbox(env, sandbox.workspaceId, sandbox.id);
  return sandbox;
};

type IThreadInfo = {
  title: string;
  project_id: string | null;
  account_id: string;
};

const loadThreadInfo = async (env: Env, threadId: string) => {
  const thread = await env.DB.prepare(
    `SELECT t.title, t.project_id, w.account_id
     FROM threads t JOIN workspaces w ON w.id = t.workspace_id WHERE t.id = ?`,
  )
    .bind(threadId)
    .first<IThreadInfo>();
  if (!thread) throw new Error("Thread not found");
  return thread;
};

const resolveArtifactId = async (
  env: Env,
  input: { artifactId?: string; threadId: string },
  title: string,
) => {
  if (input.artifactId) {
    const found = await env.DB.prepare(
      "SELECT id FROM artifacts WHERE id = ? AND thread_id = ?",
    )
      .bind(input.artifactId, input.threadId)
      .first<{ id: string }>();
    if (!found) throw new Error("Artifact not found in this thread");
    return { id: found.id, exists: true };
  }
  const found = await findArtifactByThreadTitle(env, input.threadId, title);
  return found
    ? { id: found.id, exists: true }
    : { id: `art-${crypto.randomUUID()}`, exists: false };
};

const storeFiles = async (
  env: Env,
  input: { workspaceId: string; sandboxId: string },
  dir: string,
  r2Prefix: string,
  files: Array<{ relative: string; size: number }>,
) => {
  for (const file of files) {
    const content = await readSandboxFile(
      env,
      input.workspaceId,
      input.sandboxId,
      `${dir}/${file.relative}`,
    );
    await env.BUCKET.put(`${r2Prefix}/${file.relative}`, content);
  }
};

type ISaveArtifactInput = {
  artifactId: string;
  exists: boolean;
  versionId: string;
  workspaceId: string;
  threadId: string;
  projectId: string | null;
  kind: IArtifactType;
  title: string;
  createdBy: string;
  entryPath: string;
  r2Prefix: string;
  fileCount: number;
  sizeBytes: number;
  now: number;
};

const upsertArtifactRow = async (env: Env, input: ISaveArtifactInput) => {
  if (!input.exists) {
    await env.DB.prepare(
      `INSERT INTO artifacts
        (id, workspace_id, project_id, thread_id, kind, title,
         current_version_id, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        input.artifactId,
        input.workspaceId,
        input.projectId,
        input.threadId,
        input.kind,
        input.title,
        input.versionId,
        input.createdBy,
        input.now,
        input.now,
      )
      .run();
    return;
  }
  await env.DB.prepare(
    `UPDATE artifacts
     SET current_version_id = ?, updated_at = ?, project_id = ?, kind = ?
     WHERE id = ?`,
  )
    .bind(
      input.versionId,
      input.now,
      input.projectId,
      input.kind,
      input.artifactId,
    )
    .run();
};

const insertVersionRow = async (env: Env, input: ISaveArtifactInput) => {
  await env.DB.prepare(
    `INSERT INTO artifact_versions
      (id, artifact_id, workspace_id, thread_id, entry_path, file_count,
       size_bytes, r2_prefix, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      input.versionId,
      input.artifactId,
      input.workspaceId,
      input.threadId,
      input.entryPath,
      input.fileCount,
      input.sizeBytes,
      input.r2Prefix,
      input.createdBy,
      input.now,
    )
    .run();
};

const saveArtifactRows = async (env: Env, input: ISaveArtifactInput) => {
  await upsertArtifactRow(env, input);
  await insertVersionRow(env, input);
};

export type IPublishArtifactResult = {
  artifactId: string;
  versionId: string;
  title: string;
  kind: IArtifactType;
  previewUrl: string;
  fileCount: number;
  sizeBytes: number;
  updated: boolean;
};

type IPublishInput = {
  threadId: string;
  workspaceId: string;
  createdBy: string;
  artifactId?: string;
  title?: string;
  path?: string;
  entry?: string;
  kind?: IArtifactType;
};

type IPreparedPublish = {
  input: IPublishInput;
  dir: string;
  entryPath: string;
  sandboxId: string;
  files: Array<{ relative: string; size: number }>;
  stats: { fileCount: number; sizeBytes: number };
  thread: IThreadInfo;
  title: string;
  kind: IArtifactType;
  target: { id: string; exists: boolean };
  versionId: string;
  r2Prefix: string;
};

const preparePublish = async (
  env: Env,
  input: IPublishInput,
): Promise<IPreparedPublish> => {
  const dir = normalizeDir(input.path);
  const entryPath = cleanEntry(input.entry);
  const sandbox = await sandboxForThread(env, input.threadId);
  const files = await listFiles(env, input.workspaceId, sandbox.id, dir);
  const stats = validateFiles(files, dir, entryPath);
  const thread = await loadThreadInfo(env, input.threadId);
  const title = input.title?.trim() || `${thread.title} site`;
  const html = await readSandboxFile(
    env,
    input.workspaceId,
    sandbox.id,
    `${dir}/${entryPath}`,
  );
  const kind =
    input.kind ??
    classifyArtifact({ title, path: dir, entry: entryPath, html });
  const target = await resolveArtifactId(env, input, title);
  const versionId = `ver-${crypto.randomUUID()}`;
  const r2Prefix = `artifacts/${input.workspaceId}/${target.id}/${versionId}`;
  return {
    input,
    dir,
    entryPath,
    sandboxId: sandbox.id,
    files,
    stats,
    thread,
    title,
    kind,
    target,
    versionId,
    r2Prefix,
  };
};

const completePublish = async (env: Env, prepared: IPreparedPublish) => {
  const { input, thread, target, versionId, entryPath, stats, kind } = prepared;
  await storeFiles(
    env,
    { workspaceId: input.workspaceId, sandboxId: prepared.sandboxId },
    prepared.dir,
    prepared.r2Prefix,
    prepared.files,
  );
  await saveArtifactRows(env, {
    artifactId: target.id,
    exists: target.exists,
    versionId,
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    projectId: thread.project_id,
    kind,
    title: prepared.title,
    createdBy: input.createdBy,
    entryPath,
    r2Prefix: prepared.r2Prefix,
    fileCount: stats.fileCount,
    sizeBytes: stats.sizeBytes,
    now: Date.now(),
  });
  await writeAudit(
    env,
    { id: input.createdBy, email: "", name: "", picture: null },
    {
      workspaceId: input.workspaceId,
      accountId: thread.account_id,
      threadId: input.threadId,
      kind: "artifact.published",
      data: { artifactId: target.id, versionId, title: prepared.title },
    },
  );
  return {
    artifactId: target.id,
    versionId,
    title: prepared.title,
    kind,
    previewUrl: artifactPreviewUrl(env, target.id, versionId, entryPath),
    fileCount: stats.fileCount,
    sizeBytes: stats.sizeBytes,
    updated: target.exists,
  } satisfies IPublishArtifactResult;
};

export const publishArtifactFromSandbox = async (
  env: Env,
  input: IPublishInput,
): Promise<IPublishArtifactResult> => {
  const prepared = await preparePublish(env, input);
  return completePublish(env, prepared);
};
