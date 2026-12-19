import { Hono, type Context } from "hono";
import type { AppEnv } from "../env";
import { verifyFileReadSignature } from "../files/public-url";
import { getThreadFile } from "../files/store";

const publicFiles = new Hono<AppEnv>();

const authorizedFileId = async (c: Context<AppEnv>) => {
  const fileId = c.req.param("fileId") ?? "";
  const exp = Number(c.req.query("exp"));
  const sig = c.req.query("sig") ?? "";
  if (!fileId || !sig) return null;
  return (await verifyFileReadSignature(c.env, fileId, exp, sig))
    ? fileId
    : null;
};

const servePublicFile = async (c: Context<AppEnv>) => {
  const fileId = await authorizedFileId(c);
  if (!fileId) return c.json({ error: "Forbidden" }, 403);
  const row = await getThreadFile(c.env, fileId);
  if (!row) return c.json({ error: "Not found" }, 404);
  const object = await c.env.BUCKET.get(row.r2_key);
  if (!object) return c.json({ error: "Not found" }, 404);
  const headers = new Headers({
    "content-type": row.mime || "application/octet-stream",
    "content-length": String(row.size),
    "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(row.name)}`,
    "cache-control": "private, max-age=60",
  });
  if (c.req.method === "HEAD") {
    return new Response(null, { status: 200, headers });
  }
  return new Response(object.body, { status: 200, headers });
};

publicFiles.get("/files/:fileId", servePublicFile);
publicFiles.on("HEAD", "/files/:fileId", servePublicFile);

export { publicFiles };
