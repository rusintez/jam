import type { Env } from "../env";

const maxImageBytes = 10 * 1024 * 1024;

export const storeBoardAsset = async (
  env: Env,
  input: {
    boardId: string;
    workspaceId: string;
    uploadedBy: string;
    file: File;
  },
) => {
  if (!input.file.type.startsWith("image/")) {
    throw new Error("Expected an image file");
  }
  if (input.file.size > maxImageBytes) {
    throw new Error("Image exceeds 10MiB");
  }
  const assetId = crypto.randomUUID();
  const key = `workspaces/${input.workspaceId}/boards/${input.boardId}/${assetId}`;
  await env.BUCKET.put(key, input.file.stream(), {
    httpMetadata: { contentType: input.file.type },
    customMetadata: {
      boardId: input.boardId,
      uploadedBy: input.uploadedBy,
    },
  });
  return {
    id: assetId,
    url: `/api/shell/boards/${encodeURIComponent(input.boardId)}/assets/${assetId}`,
  };
};

export const readBoardAsset = async (
  env: Env,
  input: { boardId: string; workspaceId: string; assetId: string },
) => {
  const key = `workspaces/${input.workspaceId}/boards/${input.boardId}/${input.assetId}`;
  return env.BUCKET.get(key);
};

const thumbnailType = (value: string) =>
  value === "image/webp" || value === "image/png" ? value : null;

export const storeBoardThumbnail = async (
  env: Env,
  input: {
    boardId: string;
    workspaceId: string;
    contentType: string;
    body: ArrayBuffer;
  },
) => {
  const type = thumbnailType(input.contentType);
  if (!type) throw new Error("Unsupported thumbnail type");
  if (!input.body.byteLength || input.body.byteLength > 2 * 1024 * 1024) {
    throw new Error("Invalid thumbnail size");
  }
  const rev = Date.now();
  const ext = type === "image/png" ? "png" : "webp";
  const key = `workspaces/${input.workspaceId}/boards/${input.boardId}/thumb-${rev}.${ext}`;
  const previous = await env.DB.prepare(
    "SELECT thumbnail_key FROM boards WHERE resource_id = ?",
  )
    .bind(input.boardId)
    .first<{ thumbnail_key: string | null }>();
  await env.BUCKET.put(key, input.body, {
    httpMetadata: { contentType: type },
  });
  await env.DB.prepare(
    "UPDATE boards SET thumbnail_key = ?, thumbnail_rev = ?, updated_at = ? WHERE resource_id = ?",
  )
    .bind(key, rev, rev, input.boardId)
    .run();
  if (previous?.thumbnail_key && previous.thumbnail_key !== key) {
    await env.BUCKET.delete(previous.thumbnail_key);
  }
  return { rev, updatedAt: rev };
};

export const readBoardThumbnail = async (env: Env, boardId: string) => {
  const row = await env.DB.prepare(
    "SELECT thumbnail_key FROM boards WHERE resource_id = ?",
  )
    .bind(boardId)
    .first<{ thumbnail_key: string | null }>();
  if (!row?.thumbnail_key) return null;
  return env.BUCKET.get(row.thumbnail_key);
};
