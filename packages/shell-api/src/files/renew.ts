import type { Env } from "../env";
import { getThreadAccess } from "../db/threads";
import { fail } from "../mcp/service/core";
import { ensureFileDownloadUrl } from "./public-url";
import { getThreadFile, type IThreadFileRow } from "./store";

export const renewThreadDownloadUrls = async (
  env: Env,
  userId: string,
  input: { threadId: string; fileId?: string },
) => {
  const access = await getThreadAccess(env.DB, userId, input.threadId);
  if (!access) return fail("Forbidden", 403);
  let rows: IThreadFileRow[];
  if (input.fileId) {
    const row = await getThreadFile(env, input.fileId);
    if (!row || row.thread_id !== input.threadId) {
      return fail("File not found", 404);
    }
    rows = [row];
  } else {
    const result = await env.DB.prepare(
      "SELECT * FROM thread_files WHERE thread_id = ? ORDER BY created_at DESC",
    )
      .bind(input.threadId)
      .all<IThreadFileRow>();
    rows = result.results;
  }
  const files = [];
  for (const row of rows) {
    const { url, expiresAt, renewed } = await ensureFileDownloadUrl(env, row, {
      force: true,
    });
    files.push({
      fileId: row.id,
      name: row.name,
      url,
      expiresAt,
      renewed,
    });
  }
  return { threadId: input.threadId, files };
};
