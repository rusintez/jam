import type { ISandboxSummary } from "../contracts";

export type ISandboxRow = {
  id: string;
  workspaceId: string;
  name: string;
  isDefault: boolean;
  status: string;
  spriteName: string;
  createdAt: number;
};

type IJoinedRow = {
  id: string;
  workspace_id: string;
  name: string;
  config_json: string;
  status: string;
  sprite_name: string;
  created_at: number;
};

const parseDefault = (configJson: string) => {
  try {
    const parsed = JSON.parse(configJson) as { default?: boolean };
    return parsed.default === true;
  } catch {
    return false;
  }
};

const toRow = (row: IJoinedRow): ISandboxRow => ({
  id: row.id,
  workspaceId: row.workspace_id,
  name: row.name,
  isDefault: parseDefault(row.config_json),
  status: row.status,
  spriteName: row.sprite_name,
  createdAt: row.created_at,
});

export const toSandboxSummary = (row: ISandboxRow): ISandboxSummary => ({
  id: row.id,
  name: row.name,
  isDefault: row.isDefault,
  status: row.status,
});

export const listWorkspaceSandboxRows = async (
  db: D1Database,
  workspaceId: string,
): Promise<ISandboxRow[]> => {
  const rows = await db
    .prepare(
      `SELECT r.id, r.workspace_id, r.name, r.config_json, r.created_at,
              c.status, c.sprite_name
       FROM resources r JOIN computers c ON c.id = r.id
       WHERE r.workspace_id = ? AND r.kind = 'sandbox'
       ORDER BY r.created_at ASC`,
    )
    .bind(workspaceId)
    .all<IJoinedRow>();
  return rows.results
    .map(toRow)
    .toSorted(
      (a, b) =>
        Number(b.isDefault) - Number(a.isDefault) || a.createdAt - b.createdAt,
    );
};

export const listWorkspaceSandboxes = async (
  db: D1Database,
  workspaceId: string,
): Promise<ISandboxSummary[]> =>
  (await listWorkspaceSandboxRows(db, workspaceId)).map(toSandboxSummary);

export const listThreadSandboxRows = async (
  db: D1Database,
  threadId: string,
): Promise<ISandboxRow[]> => {
  const rows = await db
    .prepare(
      `SELECT r.id, r.workspace_id, r.name, r.config_json, r.created_at,
              c.status, c.sprite_name
       FROM thread_resource_links l
       JOIN resources r ON r.id = l.resource_id
       JOIN computers c ON c.id = r.id
       WHERE l.thread_id = ? AND r.kind = 'sandbox'
       ORDER BY r.created_at ASC`,
    )
    .bind(threadId)
    .all<IJoinedRow>();
  return rows.results.map(toRow);
};

const cleanPart = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9-]/g, "-");

const spriteNameFor = (workspaceId: string, sandboxId: string) => {
  const ws = cleanPart(workspaceId);
  const sb = cleanPart(sandboxId);
  const full = `shell-${ws}-${sb}`;
  if (full.length <= 57) return full.replace(/-+$/g, "");
  const shortSb = sb.startsWith("sb-")
    ? `sb-${sb.slice(3, 11)}`
    : sb.slice(0, 8);
  return `shell-${ws}-${shortSb}`.slice(0, 57).replace(/-+$/g, "");
};

export const createSandboxRecord = async (
  db: D1Database,
  input: {
    workspaceId: string;
    ownerUserId: string;
    name: string;
    isDefault: boolean;
    id?: string;
  },
): Promise<ISandboxRow> => {
  const id = input.id ?? `sb-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  const spriteName = spriteNameFor(input.workspaceId, id);
  await db
    .prepare(
      `INSERT INTO resources (id, workspace_id, kind, name, config_json, owner_user_id, created_at)
       VALUES (?, ?, 'sandbox', ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.workspaceId,
      input.name,
      JSON.stringify({ default: input.isDefault }),
      input.ownerUserId,
      now,
    )
    .run();
  await db
    .prepare(
      `INSERT INTO computers (id, workspace_id, name, sprite_name, status, created_by, created_at)
       VALUES (?, ?, ?, ?, 'cold', ?, ?)`,
    )
    .bind(id, input.workspaceId, input.name, spriteName, input.ownerUserId, now)
    .run();
  return {
    id,
    workspaceId: input.workspaceId,
    name: input.name,
    isDefault: input.isDefault,
    status: "cold",
    spriteName,
    createdAt: now,
  };
};

export const ensureWorkspaceSandbox = async (
  db: D1Database,
  workspaceId: string,
  ownerUserId: string,
): Promise<ISandboxRow> => {
  const existing = await listWorkspaceSandboxRows(db, workspaceId);
  const preferred = existing.find(row => row.isDefault) ?? existing[0];
  if (preferred) return preferred;
  return createSandboxRecord(db, {
    workspaceId,
    ownerUserId,
    name: "Workspace",
    isDefault: true,
  });
};

export const linkSandboxToThread = async (
  db: D1Database,
  threadId: string,
  sandboxId: string,
  addedBy: string,
) => {
  await db
    .prepare(
      `INSERT OR REPLACE INTO thread_resource_links
        (thread_id, resource_id, access_json, added_by, created_at)
       VALUES (?, ?, '{"inspect":true,"use":true,"write":true}', ?, ?)`,
    )
    .bind(threadId, sandboxId, addedBy, Date.now())
    .run();
};

export const updateSandboxStatus = async (
  db: D1Database,
  sandboxId: string,
  status: string,
) => {
  await db
    .prepare("UPDATE computers SET status = ? WHERE id = ?")
    .bind(status, sandboxId)
    .run();
};

export const deleteSandboxRecord = async (
  db: D1Database,
  sandboxId: string,
) => {
  await db
    .prepare("DELETE FROM sandbox_shell_tabs WHERE sandbox_id = ?")
    .bind(sandboxId)
    .run();
  await db
    .prepare("DELETE FROM thread_resource_links WHERE resource_id = ?")
    .bind(sandboxId)
    .run();
  await db.prepare("DELETE FROM resources WHERE id = ?").bind(sandboxId).run();
  await db.prepare("DELETE FROM computers WHERE id = ?").bind(sandboxId).run();
};

export const renameSandboxRecord = async (
  db: D1Database,
  sandboxId: string,
  name: string,
) => {
  await db.batch([
    db
      .prepare("UPDATE resources SET name = ? WHERE id = ?")
      .bind(name, sandboxId),
    db
      .prepare("UPDATE computers SET name = ? WHERE id = ?")
      .bind(name, sandboxId),
  ]);
};

export const promoteSandboxDefault = async (
  db: D1Database,
  sandboxId: string,
) => {
  await db
    .prepare(
      "UPDATE resources SET config_json = '{\"default\":true}' WHERE id = ?",
    )
    .bind(sandboxId)
    .run();
};

export const deleteSandboxRows = async (db: D1Database, sandboxId: string) => {
  await db.batch([
    db
      .prepare("DELETE FROM sandbox_shell_tabs WHERE sandbox_id = ?")
      .bind(sandboxId),
    db
      .prepare("DELETE FROM thread_resource_links WHERE resource_id = ?")
      .bind(sandboxId),
    db.prepare("DELETE FROM resources WHERE id = ?").bind(sandboxId),
    db.prepare("DELETE FROM computers WHERE id = ?").bind(sandboxId),
    db
      .prepare("DELETE FROM sandbox_desktops WHERE sandbox_id = ?")
      .bind(sandboxId),
  ]);
};
