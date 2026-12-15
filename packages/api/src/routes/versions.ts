import { Hono } from "hono";
import { getAuthUser } from "../auth/session";
import { requireRole } from "../authz";
import { zBoardSnapshot, type IBoardSnapshot } from "@uikit/protocol";
import type { AppEnv } from "../env";
import { listVersions, readSnapshot, storeVersion } from "../versions";

export const versionRoutes = new Hono<AppEnv>()
  .get("/api/docs/:id/versions", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    c.header("cache-control", "no-store");
    let rows = await listVersions(c, id);
    if (!rows.results?.length) {
      const account = await getAuthUser(c);
      const snapshot = await readSnapshot(c, id);
      if (account && snapshot) {
        await storeVersion(c, id, account.id, snapshot, "Baseline").catch(
          () => undefined,
        );
        rows = await listVersions(c, id);
      }
    }
    return c.json({
      versions: (rows.results ?? []).map(row => ({
        id: row.id,
        createdAt: row.created_at,
        label: row.label,
        size: row.size,
        author: row.author_email
          ? {
              name: row.author_name,
              email: row.author_email,
            }
          : null,
      })),
    });
  })
  .post("/api/docs/:id/versions", async c => {
    const id = c.req.param("id");
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await requireRole(c, id, ["owner", "editor"]);
    const snapshot = await readSnapshot(c, id);
    if (!snapshot) return c.json({ error: "Snapshot unavailable" }, 404);
    await storeVersion(c, id, account.id, snapshot, "Manual snapshot");
    return c.json({ ok: true }, 201);
  })
  .post("/api/docs/:id/versions/:versionId/restore", async c => {
    const id = c.req.param("id");
    const versionId = c.req.param("versionId");
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await requireRole(c, id, ["owner", "editor"]);
    const version = await c.env.DB.prepare(
      "SELECT r2_key FROM doc_versions WHERE id = ? AND doc_id = ?",
    )
      .bind(versionId, id)
      .first<{ r2_key: string }>();
    if (!version) return c.json({ error: "Version not found" }, 404);
    const object = await c.env.BUCKET.get(version.r2_key);
    if (!object) return c.json({ error: "Version unavailable" }, 404);
    let snapshot: IBoardSnapshot;
    try {
      snapshot = zBoardSnapshot.parse(JSON.parse(await object.text()));
    } catch {
      return c.json({ error: "Invalid version" }, 400);
    }
    const current = await readSnapshot(c, id);
    if (current) {
      await storeVersion(c, id, account.id, current, "Before restore");
    }
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const response = await stub.fetch("https://doc.internal/snapshot", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    if (!response.ok) return c.json({ error: "Restore failed" }, 500);
    await c.env.DB.prepare(
      "UPDATE docs SET title = ?, updated_at = ? WHERE id = ?",
    )
      .bind(snapshot.doc.title, Date.now(), id)
      .run();
    return c.json({ ok: true });
  });
