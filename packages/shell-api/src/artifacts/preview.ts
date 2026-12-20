import type { Env } from "../env";
import { markdownDocumentTitle, renderMarkdownDocument } from "./markdown";
import { injectPreviewBridge } from "./preview-bridge";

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
  "access-control-allow-origin": "*",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy":
    "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https: http:; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; font-src 'self' data: https:;",
});

type IFoundObject = {
  object: {
    body: ReadableStream | null;
    text: () => Promise<string>;
  };
  resolved: string;
};

const findObject = async (
  env: Env,
  version: { r2_prefix: string; entry_path: string },
  relative: string,
): Promise<IFoundObject | null> => {
  let resolved = relative;
  let object = await env.BUCKET.get(`${version.r2_prefix}/${relative}`);
  if (!object && !relative.includes(".")) {
    object = await env.BUCKET.get(`${version.r2_prefix}/${version.entry_path}`);
    resolved = version.entry_path;
  }
  return object ? { object, resolved } : null;
};

const isMarkdownContent = (contentType: string, path: string) =>
  contentType.startsWith("text/markdown") || /\.(md|markdown)$/i.test(path);

const markdownResponse = async (
  found: IFoundObject,
  method: string,
  appOrigin?: string,
) => {
  const headers = headersFor("text/html; charset=utf-8");
  if (method === "HEAD") return new Response(null, { headers });
  const html = renderMarkdownDocument(
    markdownDocumentTitle(found.resolved),
    await found.object.text(),
  );
  return new Response(injectPreviewBridge(html, appOrigin), { headers });
};

const respondWithObject = async (
  found: IFoundObject,
  method: string,
  appOrigin?: string,
  raw?: boolean,
) => {
  const contentType = mimeFor(found.resolved);
  if (raw) {
    const headers = headersFor(contentType);
    return new Response(method === "HEAD" ? null : found.object.body, {
      headers,
    });
  }
  if (isMarkdownContent(contentType, found.resolved)) {
    return markdownResponse(found, method, appOrigin);
  }
  const headers = headersFor(contentType);
  if (!contentType.startsWith("text/html")) {
    return new Response(method === "HEAD" ? null : found.object.body, {
      headers,
    });
  }
  if (method === "HEAD") return new Response(null, { headers });
  const html = await found.object.text();
  return new Response(injectPreviewBridge(html, appOrigin), { headers });
};

export const handlePreviewRequest = async (request: Request, env: Env) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  const requestUrl = new URL(request.url);
  const raw = requestUrl.searchParams.get("raw") === "1";
  const parsed = parsePath(requestUrl.pathname);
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
  return await respondWithObject(
    found,
    request.method,
    env.SHELL_APP_ORIGIN,
    raw,
  );
};
