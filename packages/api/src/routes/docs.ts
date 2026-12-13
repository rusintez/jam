import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import {
  zCreateDoc,
  zRenameDoc,
  zShareSettings,
  type IBoardSnapshot,
  type IDocSummary,
} from "@uikit/protocol";
import { recordVisit, requireRole } from "../authz";
import type { AppEnv, Env } from "../env";
import type { ShareRole } from "../authz";
import { copyBoardAssets, readSnapshot, storeVersion } from "../versions";

type DocRow = {
  id: string;
  title: string;
  role: "owner" | "editor" | "viewer";
  created_at: number;
  updated_at: number;
  thumbnail_key: string | null;
  thumbnail_rev: number | null;
  thumbnail_updated_at: number | null;
};

const thumbnailType = (value: string): "image/webp" | "image/png" | null =>
  value === "image/webp" || value === "image/png" ? value : null;

const storeThumbnail = async (
  env: Env,
  id: string,
  type: "image/webp" | "image/png",
  body: ArrayBuffer,
) => {
  const rev = Date.now();
  const ext = type === "image/png" ? "png" : "webp";
  const key = `thumbnails/${id}/${rev}.${ext}`;
  const old = await env.DB.prepare(
    "SELECT thumbnail_key FROM docs WHERE id = ?",
  )
    .bind(id)
    .first<{ thumbnail_key: string | null }>();
  await env.BUCKET.put(key, body, { httpMetadata: { contentType: type } });
  await env.DB.prepare(
    "UPDATE docs SET thumbnail_key = ?, thumbnail_rev = ?, thumbnail_updated_at = ? WHERE id = ?",
  )
    .bind(key, rev, rev, id)
    .run();
  if (old?.thumbnail_key && old.thumbnail_key !== key) {
    await env.BUCKET.delete(old.thumbnail_key);
  }
  return rev;
};

export const docRoutes = new Hono<AppEnv>()
  .get("/api/docs", async c => {
    c.header("cache-control", "no-store");
    const rows = await c.env.DB.prepare(
      `SELECT d.id, d.title, m.role, d.created_at, d.updated_at, d.thumbnail_key, d.thumbnail_rev, d.thumbnail_updated_at
       FROM docs d
       JOIN doc_members m ON m.doc_id = d.id
       WHERE m.user_id = ? AND d.deleted_at IS NULL
       ORDER BY d.updated_at DESC`,
    )
      .bind(c.get("user"))
      .all<DocRow>();
    const docs: IDocSummary[] = (rows.results ?? []).map(row => ({
      id: row.id,
      title: row.title,
      role: row.role,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      thumbnailRev: row.thumbnail_rev ?? undefined,
      thumbnailUpdatedAt: row.thumbnail_updated_at ?? undefined,
    }));
    return c.json({ docs });
  })
  .post("/api/docs", zValidator("json", zCreateDoc), async c => {
    const user = c.get("user");
    const title = c.req.valid("json").title ?? "Untitled board";
    const now = Date.now();
    const id = `doc-${crypto.randomUUID()}`;
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO docs (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(id, user, title, now, now),
      c.env.DB.prepare(
        "INSERT INTO doc_members (doc_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)",
      ).bind(id, user, now),
    ]);
    const initial: IBoardSnapshot = {
      doc: {
        version: 1,
        title,
        objects: {},
        connectors: [],
        sizes: {},
        order: [],
      },
      positions: {},
    };
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const initialized = await stub.fetch("https://doc.internal/snapshot", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(initial),
    });
    if (!initialized.ok) {
      await c.env.DB.prepare("DELETE FROM docs WHERE id = ?").bind(id).run();
      await c.env.DB.prepare("DELETE FROM doc_members WHERE doc_id = ?")
        .bind(id)
        .run();
      return c.json({ error: "Could not initialize document" }, 500);
    }
    await storeVersion(c, id, user, initial, "Created").catch(() => undefined);
    return c.json(
      { doc: { id, title, role: "owner", createdAt: now, updatedAt: now } },
      201,
    );
  })
  .post("/api/docs/:id/duplicate", async c => {
    const sourceId = c.req.param("id");
    const user = c.get("user");
    await requireRole(c, sourceId, ["owner", "editor"]);
    const source = await readSnapshot(c, sourceId);
    if (!source) return c.json({ error: "Snapshot unavailable" }, 404);
    const id = `doc-${crypto.randomUUID()}`;
    const title = `${source.doc.title} copy`.slice(0, 200);
    const snapshot = await copyBoardAssets(c.env, sourceId, id, source);
    snapshot.doc.title = title;
    const now = Date.now();
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO docs (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(id, user, title, now, now),
      c.env.DB.prepare(
        "INSERT INTO doc_members (doc_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)",
      ).bind(id, user, now),
    ]);
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const initialized = await stub.fetch("https://doc.internal/snapshot", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    if (!initialized.ok) {
      await c.env.DB.prepare("DELETE FROM docs WHERE id = ?").bind(id).run();
      await c.env.DB.prepare("DELETE FROM doc_members WHERE doc_id = ?")
        .bind(id)
        .run();
      return c.json({ error: "Could not duplicate board" }, 500);
    }
    await storeVersion(c, id, user, snapshot, "Duplicated").catch(
      () => undefined,
    );
    return c.json(
      {
        doc: {
          id,
          title,
          role: "owner",
          createdAt: now,
          updatedAt: now,
        },
      },
      201,
    );
  })
  .get("/api/docs/:id", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor", "viewer"]);
    c.header("cache-control", "no-store");
    const row = await c.env.DB.prepare(
      `SELECT id, title, created_at, updated_at
       FROM docs
       WHERE id = ? AND deleted_at IS NULL`,
    )
      .bind(id)
      .first<Omit<DocRow, "role">>();
    if (!row) return c.json({ error: "Not found" }, 404);
    await recordVisit(c, id);
    return c.json({
      doc: {
        id: row.id,
        title: row.title,
        role,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      } satisfies IDocSummary,
    });
  })
  .patch("/api/docs/:id", zValidator("json", zRenameDoc), async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const now = Date.now();
    const title = c.req.valid("json").title;
    await c.env.DB.prepare(
      "UPDATE docs SET title = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(title, now, id)
      .run();
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const current = await stub.fetch("https://doc.internal/snapshot");
    if (current.ok) {
      const data = (await current.json()) as { snapshot?: IBoardSnapshot };
      if (data.snapshot) {
        data.snapshot.doc.title = title;
        await stub.fetch("https://doc.internal/snapshot", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data.snapshot),
        });
      }
    }
    return c.json({ ok: true, updatedAt: now });
  })
  .delete("/api/docs/:id", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner"]);
    const row = await c.env.DB.prepare(
      "SELECT thumbnail_key FROM docs WHERE id = ?",
    )
      .bind(id)
      .first<{ thumbnail_key: string | null }>();
    await c.env.DB.prepare(
      "UPDATE docs SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(Date.now(), Date.now(), id)
      .run();
    if (row?.thumbnail_key) await c.env.BUCKET.delete(row.thumbnail_key);
    return c.json({ ok: true });
  })
  .post("/api/docs/:id/thumbnail", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const type = thumbnailType(c.req.header("content-type") ?? "");
    if (!type) return c.json({ error: "Unsupported thumbnail type" }, 400);
    const body = await c.req.arrayBuffer();
    if (!body.byteLength || body.byteLength > 2 * 1024 * 1024) {
      return c.json({ error: "Invalid thumbnail size" }, 400);
    }
    const rev = await storeThumbnail(c.env, id, type, body);
    return c.json({ rev, updatedAt: rev });
  })
  .get("/api/docs/:id/thumbnail", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    const row = await c.env.DB.prepare(
      "SELECT thumbnail_key FROM docs WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(id)
      .first<{ thumbnail_key: string | null }>();
    if (!row?.thumbnail_key) return c.json({ error: "Not found" }, 404);
    const object = await c.env.BUCKET.get(row.thumbnail_key);
    if (!object) return c.json({ error: "Not found" }, 404);
    return new Response(object.body, {
      headers: {
        "content-type": object.httpMetadata?.contentType ?? "image/webp",
        "cache-control": "private, max-age=31536000, immutable",
      },
    });
  })
  .get("/api/docs/:id/share", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor", "viewer"]);
    c.header("cache-control", "no-store");
    const row = await c.env.DB.prepare(
      "SELECT share_role FROM docs WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(id)
      .first<{ share_role: ShareRole }>();
    if (!row) return c.json({ error: "Not found" }, 404);
    return c.json({ shareRole: row.share_role, role });
  })
  .patch("/api/docs/:id/share", zValidator("json", zShareSettings), async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner"]);
    await c.env.DB.prepare(
      "UPDATE docs SET share_role = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(c.req.valid("json").shareRole, Date.now(), id)
      .run();
    return c.json({ ok: true });
  });
