import type { Context } from "hono";
import type { IBoardSnapshot } from "@uikit/protocol";
import type { AppEnv, Env } from "./env";

export const VERSION_INTERVAL = 5 * 60 * 1000;
export const MAX_VERSIONS = 50;

export const copyBoardAssets = async (
  env: Env,
  sourceId: string,
  targetId: string,
  snapshot: IBoardSnapshot,
) => {
  const raw = JSON.stringify(snapshot);
  const pattern = /\/api\/assets\/[^/]+\/([^/"']+)/g;
  const assetIds = [
    ...new Set([...raw.matchAll(pattern)].map(match => match[1])),
  ]
    .filter((id): id is string => Boolean(id))
    .slice(0, 100);
  for (const assetId of assetIds) {
    const object = await env.BUCKET.get(`docs/${sourceId}/${assetId}`);
    if (!object) continue;
    await env.BUCKET.put(`docs/${targetId}/${assetId}`, object.body, {
      httpMetadata: object.httpMetadata,
      customMetadata: { ...object.customMetadata, docId: targetId },
    });
  }
  return JSON.parse(
    raw.replaceAll(`/api/assets/${sourceId}/`, `/api/assets/${targetId}/`),
  ) as IBoardSnapshot;
};

export const readSnapshot = async (c: Context<AppEnv>, docId: string) => {
  const stub = c.env.DOCS.get(c.env.DOCS.idFromName(docId));
  const response = await stub.fetch("https://doc.internal/snapshot");
  if (!response.ok) return null;
  const data = (await response.json()) as { snapshot?: IBoardSnapshot };
  return data.snapshot ?? null;
};

export const pruneVersions = async (env: Env, docId: string) => {
  const stale = await env.DB.prepare(
    `SELECT id, r2_key FROM doc_versions WHERE doc_id = ?
     ORDER BY created_at DESC LIMIT -1 OFFSET ?`,
  )
    .bind(docId, MAX_VERSIONS)
    .all<{ id: string; r2_key: string }>();
  for (const version of stale.results ?? []) {
    await env.BUCKET.delete(version.r2_key);
    await env.DB.prepare("DELETE FROM doc_versions WHERE id = ?")
      .bind(version.id)
      .run();
  }
};

export const storeVersion = async (
  c: Context<AppEnv>,
  docId: string,
  userId: string,
  snapshot: IBoardSnapshot,
  label: string | null,
) => {
  const id = `ver-${crypto.randomUUID()}`;
  const key = `versions/${docId}/${id}.json`;
  const body = JSON.stringify(snapshot);
  await c.env.BUCKET.put(key, body, {
    httpMetadata: { contentType: "application/json" },
  });
  await c.env.DB.prepare(
    `INSERT INTO doc_versions (id, doc_id, created_by, created_at, label, r2_key, size)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, docId, userId, Date.now(), label, key, body.length)
    .run();
  await pruneVersions(c.env, docId);
};

export const maybeStoreVersion = async (
  c: Context<AppEnv>,
  docId: string,
  userId: string,
) => {
  const latest = await c.env.DB.prepare(
    "SELECT created_at FROM doc_versions WHERE doc_id = ? ORDER BY created_at DESC LIMIT 1",
  )
    .bind(docId)
    .first<{ created_at: number }>();
  if (latest && Date.now() - latest.created_at < VERSION_INTERVAL) return;
  const snapshot = await readSnapshot(c, docId);
  if (!snapshot) return;
  await storeVersion(c, docId, userId, snapshot, null);
};

export const listVersions = async (c: Context<AppEnv>, docId: string) =>
  c.env.DB.prepare(
    `SELECT v.id, v.created_at, v.label, v.size,
            u.name AS author_name, u.email AS author_email
     FROM doc_versions v LEFT JOIN users u ON u.id = v.created_by
     WHERE v.doc_id = ? ORDER BY v.created_at DESC`,
  )
    .bind(docId)
    .all<{
      id: string;
      created_at: number;
      label: string | null;
      size: number;
      author_name: string | null;
      author_email: string | null;
    }>();
