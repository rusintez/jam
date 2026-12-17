import type { Env } from "../env";
import { getSandboxInfo } from "../sandboxes/client";
import { getPortalSecret, ensureSitePortal } from "./portal";
import { siteHost, siteSlugFromRequest } from "./config";
import { getSiteBySlugRow } from "./store";

const siteErrorPage = (status: number, title: string, message: string) =>
  new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#f4f4f5;font:16px/1.5 system-ui,sans-serif}main{max-width:32rem;padding:24px;text-align:center}p{color:#a1a1aa}</style></head><body><main><h1>${title}</h1><p>${message}</p></main></body></html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    },
  );

export const sanitizeSiteCookies = (value: string) => {
  const kept: string[] = [];
  for (const part of value.split(";")) {
    const item = part.trim();
    const eq = item.indexOf("=");
    if (eq <= 0) continue;
    const name = item.slice(0, eq).trim().toLowerCase();
    if (name.startsWith("shell_")) continue;
    kept.push(item);
  }
  return kept.join("; ");
};

const spriteOrigin = (url: string) => {
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname.endsWith(".sprites.app")
  ) {
    throw new Error("Invalid sandbox URL");
  }
  return parsed.origin;
};

const buildProxyHeaders = (
  request: Request,
  port: number,
  secret: string,
  externalHost: string,
) => {
  const headers = new Headers(request.headers);
  const incomingUrl = new URL(request.url);
  const cookie = headers.get("cookie");
  if (cookie) {
    const cleaned = sanitizeSiteCookies(cookie);
    if (cleaned) headers.set("cookie", cleaned);
    else headers.delete("cookie");
  }
  headers.delete("x-shell-portal-secret");
  headers.delete("x-shell-external-host");
  headers.delete("x-shell-external-proto");
  headers.set("x-shell-target-port", String(port));
  headers.set("x-shell-portal-secret", secret);
  headers.set("x-shell-external-host", externalHost);
  headers.set("x-shell-external-proto", incomingUrl.protocol.replace(":", ""));
  headers.set("x-forwarded-host", externalHost);
  headers.set("x-forwarded-proto", incomingUrl.protocol.replace(":", ""));
  return headers;
};

const resolvePortalSecret = async (
  env: Env,
  row: { workspace_id: string; sandbox_id: string },
) => {
  const existing = await getPortalSecret(env, row.sandbox_id);
  if (existing) return existing;
  return ensureSitePortal(env, {
    workspaceId: row.workspace_id,
    sandboxId: row.sandbox_id,
  });
};

const proxySiteRequest = async (
  request: Request,
  env: Env,
  row: {
    workspace_id: string;
    sandbox_id: string;
    slug: string;
    port: number;
  },
  localPath?: string,
) => {
  const info = await getSandboxInfo(env, row.workspace_id, row.sandbox_id);
  if (!info?.url) {
    return siteErrorPage(
      503,
      "Site unavailable",
      "The sandbox is not available right now.",
    );
  }
  const secret = await resolvePortalSecret(env, row);
  const incoming = new URL(request.url);
  const proxiedPath = localPath ?? incoming.pathname;
  const target = new URL(
    `${proxiedPath}${incoming.search}`,
    `${spriteOrigin(info.url)}/`,
  );
  const method = request.method;
  const externalHost = localPath ? siteHost(env, row.slug) : incoming.host;
  return fetch(target, {
    method,
    headers: buildProxyHeaders(request, row.port, secret, externalHost),
    body: method === "GET" || method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });
};

export const handleSiteRequest = async (
  request: Request,
  env: Env,
  local?: { slug: string; path: string },
) => {
  const slug = local?.slug ?? siteSlugFromRequest(request, env);
  if (!slug) {
    return siteErrorPage(
      404,
      "Site not found",
      "No site is configured for this address.",
    );
  }
  const row = await getSiteBySlugRow(env, slug);
  if (!row) {
    return siteErrorPage(
      404,
      "Site not found",
      "This site does not exist or was removed.",
    );
  }
  try {
    return await proxySiteRequest(request, env, row, local?.path);
  } catch (error) {
    console.error("site proxy failed", error);
    return siteErrorPage(
      502,
      "Could not reach site",
      "The server in the sandbox did not respond.",
    );
  }
};
