import type { Env } from "../env";

const MIME: Record<string, string> = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  svg: "image/svg+xml",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
  woff2: "font/woff2",
  woff: "font/woff",
  pdf: "application/pdf",
};

const mimeFor = (path: string) => {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return MIME[ext] ?? "application/octet-stream";
};

const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });

const parsePath = (pathname: string) => {
  const match = /^\/p\/([^/]+)\/([^/]+)(?:\/(.*))?$/.exec(pathname);
  if (!match) return null;
  const raw = decodeURIComponent(match[3] ?? "");
  const parts: string[] = [];
  for (const part of raw.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") return null;
    parts.push(part);
  }
  return {
    artifactId: decodeURIComponent(match[1]!),
    versionId: decodeURIComponent(match[2]!),
    relative: parts.join("/"),
  };
};

const headersFor = (contentType: string) => ({
  "content-type": contentType,
  "cache-control": "public, max-age=300",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy":
    "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https: http:; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; font-src 'self' data: https:;",
});

const findObject = async (
  env: Env,
  version: { r2_prefix: string; entry_path: string },
  relative: string,
) => {
  let resolved = relative;
  let object = await env.BUCKET.get(`${version.r2_prefix}/${relative}`);
  if (!object && !relative.includes(".")) {
    object = await env.BUCKET.get(`${version.r2_prefix}/${version.entry_path}`);
    resolved = version.entry_path;
  }
  return object ? { object, resolved } : null;
};

export const handlePreviewRequest = async (request: Request, env: Env) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  const parsed = parsePath(new URL(request.url).pathname);
  if (!parsed) return notFound();
  const version = await env.DB.prepare(
    `SELECT r2_prefix, entry_path FROM artifact_versions
     WHERE id = ? AND artifact_id = ?`,
  )
    .bind(parsed.versionId, parsed.artifactId)
    .first<{ r2_prefix: string; entry_path: string }>();
  if (!version) return notFound();
  const found = await findObject(
    env,
    version,
    parsed.relative || version.entry_path,
  );
  if (!found) return notFound();
  return new Response(request.method === "HEAD" ? null : found.object.body, {
    headers: headersFor(mimeFor(found.resolved)),
  });
};
