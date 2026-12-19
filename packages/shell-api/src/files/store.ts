import type { IFilePart } from "../contracts";
import type { IThreadRow } from "../db/rows";
import type { Env } from "../env";
import { ensureSandbox, execInSandbox } from "../sandboxes/client";
import { listThreadSandboxRows } from "../sandboxes/store";

export const MAX_FILE_BYTES = 15 * 1024 * 1024;

export type IThreadFileRow = {
  id: string;
  workspace_id: string;
  thread_id: string;
  name: string;
  mime: string;
  size: number;
  r2_key: string;
  source: string;
  created_by: string;
  created_at: number;
  download_url?: string | null;
  download_url_expires_at?: number | null;
};

const MIME_BY_EXT: Record<string, string> = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  zip: "application/zip",
  gz: "application/gzip",
  tar: "application/x-tar",
};

export const guessMime = (name: string) => {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
};

const cleanName = (raw: string) => {
  const base = raw.split(/[\\/]/).pop()?.trim() || "file";
  return base.slice(0, 180);
};

export const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
};

export const base64ToBytes = (value: string) =>
  Uint8Array.from(atob(value), char => char.charCodeAt(0));

export const createThreadFile = async (
  env: Env,
  input: {
    thread: Pick<IThreadRow, "id" | "workspace_id">;
    name: string;
    mime?: string;
    bytes: Uint8Array;
    source: "upload" | "sandbox";
    createdBy: string;
  },
): Promise<IFilePart> => {
  if (input.bytes.byteLength === 0) throw new Error("File is empty");
  if (input.bytes.byteLength > MAX_FILE_BYTES) {
    throw new Error("File exceeds the 15 MB limit");
  }
  const id = `file-${crypto.randomUUID()}`;
  const name = cleanName(input.name);
  const mime = input.mime?.trim() || guessMime(name);
  const r2Key = `thread-files/${input.thread.workspace_id}/${input.thread.id}/${id}`;
  await env.BUCKET.put(r2Key, input.bytes, {
    httpMetadata: { contentType: mime },
  });
  try {
    await env.DB.prepare(
      `INSERT INTO thread_files
        (id, workspace_id, thread_id, name, mime, size, r2_key, source, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        input.thread.workspace_id,
        input.thread.id,
        name,
        mime,
        input.bytes.byteLength,
        r2Key,
        input.source,
        input.createdBy,
        Date.now(),
      )
      .run();
  } catch (error) {
    await env.BUCKET.delete(r2Key).catch(() => undefined);
    throw error;
  }
  return { type: "file", id, name, mime, size: input.bytes.byteLength };
};

export const getThreadFile = async (env: Env, fileId: string) =>
  env.DB.prepare("SELECT * FROM thread_files WHERE id = ?")
    .bind(fileId)
    .first<IThreadFileRow>();

const normalizeSandboxPath = (raw: string) => {
  const rooted = raw.trim().startsWith("/")
    ? raw.trim()
    : `/workspace/${raw.trim()}`;
  const parts: string[] = [];
  for (const part of rooted.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  const absolute = `/${parts.join("/")}`;
  if (absolute !== "/workspace" && !absolute.startsWith("/workspace/")) {
    throw new Error("Sandbox paths must stay under /workspace");
  }
  return absolute;
};

const shellQuote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;

const resolveAttachmentSandbox = async (
  env: Env,
  thread: IThreadRow,
  sandboxRef: string | undefined,
) => {
  const rows = await listThreadSandboxRows(env.DB, thread.id);
  if (rows.length === 0) throw new Error("No sandbox is linked to this thread");
  const ref = sandboxRef?.trim();
  const sandbox =
    (ref
      ? rows.find(row => row.id === ref || row.name === ref)
      : (rows.find(row => row.isDefault) ?? rows[0])) ?? rows[0];
  if (!sandbox) throw new Error("Sandbox not found");
  await ensureSandbox(env, thread.workspace_id, sandbox.id);
  return sandbox;
};

const readSandboxBase64 = async (
  env: Env,
  thread: IThreadRow,
  sandboxId: string,
  absolute: string,
) => {
  const result = await execInSandbox(
    env,
    thread.workspace_id,
    sandboxId,
    `base64 < ${shellQuote(absolute)} | tr -d '\n'`,
    { cwd: "/workspace", timeoutMs: 30_000 },
  );
  if (result.exitCode !== 0 || !result.stdout.trim()) {
    throw new Error(
      result.stderr.trim() || `Could not read ${absolute} from the sandbox`,
    );
  }
  if (result.stdout.length > Math.ceil((MAX_FILE_BYTES * 4) / 3) + 16) {
    throw new Error("File exceeds the 15 MB limit");
  }
  return result.stdout.trim();
};

export const readSandboxAttachment = async (
  env: Env,
  thread: IThreadRow,
  sandboxRef: string | undefined,
  rawPath: string,
  overrideName: string | undefined,
  actorId: string,
): Promise<IFilePart> => {
  const sandbox = await resolveAttachmentSandbox(env, thread, sandboxRef);
  const absolute = normalizeSandboxPath(rawPath);
  const base64 = await readSandboxBase64(env, thread, sandbox.id, absolute);
  const name = cleanName(
    overrideName?.trim() || absolute.split("/").pop() || "file",
  );
  return createThreadFile(env, {
    thread,
    name,
    mime: guessMime(name),
    bytes: base64ToBytes(base64),
    source: "sandbox",
    createdBy: actorId,
  });
};

export const deleteThreadFile = async (env: Env, fileId: string) => {
  const row = await getThreadFile(env, fileId);
  if (!row) return;
  await env.BUCKET.delete(row.r2_key).catch(() => undefined);
  await env.DB.prepare("DELETE FROM thread_files WHERE id = ?")
    .bind(fileId)
    .run();
};
