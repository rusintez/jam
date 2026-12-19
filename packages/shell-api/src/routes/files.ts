import { Hono, type Context } from "hono";
import { zFileArtifactResult, zUploadFileResult } from "../contracts";
import type { AppEnv, Env } from "../env";
import {
  ensureMarkdownFileArtifact,
  isMarkdownFile,
} from "../artifacts/file-artifacts";
import { getThreadAccess } from "../db/threads";
import {
  createThreadFile,
  deleteThreadFile,
  getThreadFile,
  MAX_FILE_BYTES,
} from "../files/store";
import { writeAudit } from "../mcp/service/core";

const files = new Hono<AppEnv>();

type IUploadAccess = NonNullable<Awaited<ReturnType<typeof getThreadAccess>>>;

const threadStub = (env: Env, threadId: string) =>
  env.THREAD.get(env.THREAD.idFromName(`thread:${threadId}`));

const forwardHeaders = (
  user: NonNullable<AppEnv["Variables"]["user"]>,
  principal: boolean,
) => {
  const headers = new Headers({
    "content-type": "application/json",
    "x-shell-user-id": user.id,
    "x-shell-user-name": user.name,
    "x-shell-principal": principal ? "true" : "false",
  });
  if (user.picture) headers.set("x-shell-user-picture", user.picture);
  return headers;
};

const parseUpload = async (request: Request) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { error: "Invalid upload" as const };
  }
  const uploaded = form.get("file");
  if (!(uploaded instanceof File))
    return { error: "File is required" as const };
  if (uploaded.size === 0) return { error: "File is empty" as const };
  if (uploaded.size > MAX_FILE_BYTES) {
    return {
      error: "File exceeds the 15 MB limit" as const,
      status: 413 as const,
    };
  }
  const caption =
    typeof form.get("text") === "string" ? String(form.get("text")).trim() : "";
  return { uploaded, caption };
};

const canUpload = (access: IUploadAccess) =>
  (access.thread.kind === "thread" || access.role === "principal") &&
  !access.thread.read_only;

const postFileMessage = async (
  env: Env,
  access: IUploadAccess,
  user: NonNullable<AppEnv["Variables"]["user"]>,
  file: Awaited<ReturnType<typeof createThreadFile>>,
  caption: string,
) => {
  const parts = caption
    ? [file, { type: "text" as const, text: caption }]
    : [file];
  const headers = forwardHeaders(user, access.role === "principal");
  headers.set("x-shell-thread-id", access.thread.id);
  return threadStub(env, access.thread.id).fetch(
    "https://thread.internal/messages",
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        clientMutationId: `upload-${crypto.randomUUID()}`,
        parts,
      }),
    },
  );
};

const finishUpload = async (
  c: Context<AppEnv>,
  access: IUploadAccess,
  file: Awaited<ReturnType<typeof createThreadFile>>,
  response: Response,
) => {
  if (!response.ok) {
    await deleteThreadFile(c.env, file.id);
    const detail = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    return c.json(
      { error: detail?.error ?? "Could not post file" },
      response.status === 403 ? 403 : 500,
    );
  }
  const result = (await response.json()) as { messageId: string; seq: number };
  await writeAudit(c.env, c.get("user"), {
    workspaceId: access.thread.workspace_id,
    accountId: access.workspace.account_id,
    threadId: access.thread.id,
    kind: "file.uploaded",
    data: { fileId: file.id, name: file.name, size: file.size },
  });
  return c.json(
    zUploadFileResult.parse({
      file,
      messageId: result.messageId,
      seq: result.seq,
    }),
    201,
  );
};

const uploadAccess = async (c: Context<AppEnv>) => {
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    c.req.param("threadId") ?? "",
  );
  if (!access) return { error: "Forbidden" as const, status: 403 as const };
  if (!canUpload(access)) {
    return {
      error: access.thread.read_only ? "Thread is read-only" : "Forbidden",
      status: 403 as const,
    };
  }
  return { access };
};

const uploadFile = async (c: Context<AppEnv>) => {
  const guard = await uploadAccess(c);
  if ("error" in guard) {
    return c.json({ error: guard.error }, guard.status);
  }
  const access = guard.access;
  const parsed = await parseUpload(c.req.raw);
  if ("error" in parsed) {
    return c.json({ error: parsed.error }, parsed.status ?? 400);
  }
  const bytes = new Uint8Array(await parsed.uploaded.arrayBuffer());
  const file = await createThreadFile(c.env, {
    thread: access.thread,
    name: parsed.uploaded.name || "file",
    mime: parsed.uploaded.type || undefined,
    bytes,
    source: "upload",
    createdBy: c.get("userId"),
  });
  const response = await postFileMessage(
    c.env,
    access,
    c.get("user"),
    file,
    parsed.caption,
  );
  return finishUpload(c, access, file, response);
};

const downloadFile = async (c: Context<AppEnv>) => {
  const row = await getThreadFile(c.env, c.req.param("fileId") ?? "");
  if (!row) return c.json({ error: "File not found" }, 404);
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    row.thread_id,
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  const object = await c.env.BUCKET.get(row.r2_key);
  if (!object) return c.json({ error: "File not found" }, 404);
  const inline = c.req.query("inline") === "1";
  const headers = new Headers({
    "content-type": row.mime || "application/octet-stream",
    "content-length": String(row.size),
    "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.name)}`,
    "cache-control": "private, max-age=0, must-revalidate",
  });
  return new Response(object.body, { status: 200, headers });
};

const openFileArtifact = async (c: Context<AppEnv>) => {
  const row = await getThreadFile(c.env, c.req.param("fileId") ?? "");
  if (!row) return c.json({ error: "File not found" }, 404);
  const access = await getThreadAccess(
    c.env.DB,
    c.get("userId"),
    row.thread_id,
  );
  if (!access) return c.json({ error: "Forbidden" }, 403);
  if (!isMarkdownFile(row)) {
    return c.json({ error: "Only markdown files open in Studio" }, 415);
  }
  const result = await ensureMarkdownFileArtifact(c.env, row, c.get("userId"));
  await writeAudit(c.env, c.get("user"), {
    workspaceId: row.workspace_id,
    accountId: access.workspace.account_id,
    threadId: row.thread_id,
    kind: "artifact.published",
    data: {
      artifactId: result.artifactId,
      versionId: result.versionId,
      title: result.title,
      sourceFileId: row.id,
    },
  });
  return c.json(zFileArtifactResult.parse(result));
};

files.post("/threads/:threadId/files", uploadFile);
files.get("/files/:fileId", downloadFile);
files.post("/files/:fileId/artifact", openFileArtifact);

export { files };
