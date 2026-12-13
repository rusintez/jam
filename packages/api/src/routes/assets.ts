import { Hono } from "hono";
import type { AppEnv } from "../env";
import { requireRole } from "../authz";

export const assetRoutes = new Hono<AppEnv>()
  .post("/api/docs/:id/assets", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || !file.type.startsWith("image/")) {
      return c.json({ error: "Expected an image file" }, 400);
    }
    if (file.size > 10 * 1024 * 1024) {
      return c.json({ error: "Image exceeds 10MiB" }, 413);
    }
    const assetId = crypto.randomUUID();
    const key = `docs/${id}/${assetId}`;
    await c.env.BUCKET.put(key, file.stream(), {
      httpMetadata: { contentType: file.type },
      customMetadata: { docId: id, uploadedBy: c.get("user") },
    });
    return c.json({ id: assetId, url: `/api/assets/${id}/${assetId}` }, 201);
  })
  .get("/api/assets/:docId/:assetId", async c => {
    const docId = c.req.param("docId");
    await requireRole(c, docId, ["owner", "editor", "viewer"]);
    const key = `docs/${docId}/${c.req.param("assetId")}`;
    const object = await c.env.BUCKET.get(key);
    if (!object) return c.json({ error: "Not found" }, 404);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("cache-control", "private, max-age=31536000, immutable");
    headers.set("x-content-type-options", "nosniff");
    headers.set("cross-origin-resource-policy", "same-origin");
    headers.set(
      "content-security-policy",
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    );
    return new Response(object.body, { headers });
  });
