import type { ISite, ISiteList } from "../contracts";
import type { Env } from "../env";
import { siteUrl } from "./config";

export type ISiteRow = {
  id: string;
  workspace_id: string;
  project_id: string | null;
  thread_id: string | null;
  sandbox_id: string;
  slug: string;
  port: number;
  title: string;
  created_by: string;
  archived_at?: number | null;
  created_at: number;
  updated_at: number;
};

type ISiteJoinedRow = ISiteRow & {
  thread_title: string | null;
  creator_name: string | null;
};

const SITE_SELECT = `
  SELECT s.*, t.title AS thread_title, u.name AS creator_name
  FROM sites s
  LEFT JOIN threads t ON t.id = s.thread_id
  LEFT JOIN users u ON u.id = s.created_by`;

const toSite = (env: Env, row: ISiteJoinedRow): ISite => ({
  id: row.id,
  workspaceId: row.workspace_id,
  projectId: row.project_id,
  threadId: row.thread_id,
  threadTitle: row.thread_title,
  sandboxId: row.sandbox_id,
  slug: row.slug,
  port: row.port,
  title: row.title,
  url: siteUrl(env, row.slug),
  createdBy: row.created_by,
  creatorName: row.creator_name ?? "Teammate",
  ...(row.archived_at ? { archivedAt: row.archived_at } : {}),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const listSites = async (
  env: Env,
  input: {
    workspaceId: string;
    userId: string;
    principal: boolean;
    threadId?: string;
  },
): Promise<ISiteList> => {
  const clauses = ["s.workspace_id = ?", "s.archived_at IS NULL"];
  const binds: unknown[] = [input.workspaceId];
  if (!input.principal) {
    clauses.push(
      "EXISTS (SELECT 1 FROM thread_members tm WHERE tm.thread_id = s.thread_id AND tm.user_id = ?)",
    );
    binds.push(input.userId);
  }
  if (input.threadId) {
    clauses.push("s.thread_id = ?");
    binds.push(input.threadId);
  }
  const rows = await env.DB.prepare(
    `${SITE_SELECT} WHERE ${clauses.join(" AND ")} ORDER BY s.created_at DESC`,
  )
    .bind(...binds)
    .all<ISiteJoinedRow>();
  return { sites: rows.results.map(row => toSite(env, row)) };
};

export const getSiteBySlugRow = async (env: Env, slug: string) =>
  env.DB.prepare(`${SITE_SELECT} WHERE s.slug = ? AND s.archived_at IS NULL`)
    .bind(slug)
    .first<ISiteJoinedRow>();

export const getSiteById = async (env: Env, siteId: string) => {
  const row = await env.DB.prepare(
    `${SITE_SELECT} WHERE s.id = ? AND s.archived_at IS NULL`,
  )
    .bind(siteId)
    .first<ISiteJoinedRow>();
  return row ? toSite(env, row) : null;
};

export const getSiteRowById = async (env: Env, siteId: string) =>
  env.DB.prepare("SELECT * FROM sites WHERE id = ? AND archived_at IS NULL")
    .bind(siteId)
    .first<ISiteRow>();

export const findSiteForThread = async (
  env: Env,
  threadId: string,
  identifier: string,
) => {
  const row = await env.DB.prepare(
    `SELECT * FROM sites
     WHERE thread_id = ? AND (id = ? OR slug = ?) AND archived_at IS NULL`,
  )
    .bind(threadId, identifier, identifier)
    .first<ISiteRow>();
  return row;
};

export const slugTaken = async (env: Env, slug: string, exceptId?: string) => {
  const row = await env.DB.prepare("SELECT id FROM sites WHERE slug = ?")
    .bind(slug)
    .first<{ id: string }>();
  return Boolean(row && row.id !== exceptId);
};

export const insertSiteRow = async (
  env: Env,
  row: ISiteRow,
): Promise<ISiteRow> => {
  await env.DB.prepare(
    `INSERT INTO sites
      (id, workspace_id, project_id, thread_id, sandbox_id, slug, port, title, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      row.id,
      row.workspace_id,
      row.project_id,
      row.thread_id,
      row.sandbox_id,
      row.slug,
      row.port,
      row.title,
      row.created_by,
      row.created_at,
      row.updated_at,
    )
    .run();
  return row;
};

export const updateSiteRow = async (
  env: Env,
  siteId: string,
  patch: { title: string; slug: string; updatedAt: number },
) => {
  await env.DB.prepare(
    "UPDATE sites SET title = ?, slug = ?, updated_at = ? WHERE id = ?",
  )
    .bind(patch.title, patch.slug, patch.updatedAt, siteId)
    .run();
};

export const archiveSiteRow = async (env: Env, siteId: string) => {
  const now = Date.now();
  await env.DB.prepare(
    "UPDATE sites SET archived_at = COALESCE(archived_at, ?), updated_at = ? WHERE id = ?",
  )
    .bind(now, now, siteId)
    .run();
  return now;
};
