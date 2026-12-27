import { app } from "./app";
import { isDesktopOriginRequest } from "./workspaces/desktop-auth";
import { handlePreviewRequest } from "./artifacts/preview";
import { isPreviewOriginRequest } from "./artifacts/config";
import { handleDesktopRequest } from "./workspaces/desktop";
import { isSiteHostRequest, localSitePath } from "./sites/config";
import { handleSiteRequest } from "./sites/proxy";
import type { Env } from "./env";

const handleLocalPreview = (request: Request, env: Env) => {
  const { pathname } = new URL(request.url);
  return (
    env.ENVIRONMENT !== "production" &&
    (pathname === "/p" || pathname.startsWith("/p/"))
  );
};

const STATIC_EXT =
  /\.(?:js|mjs|css|map|json|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|webmanifest|txt|xml)$/i;

const isStaticAssetPath = (pathname: string) =>
  pathname === "/sw.js" ||
  pathname === "/manifest.webmanifest" ||
  pathname.startsWith("/assets/") ||
  pathname.startsWith("/icons/") ||
  STATIC_EXT.test(pathname);

const fetchAssets = async (request: Request, env: Env) => {
  const response = await env.ASSETS.fetch(request);
  const pathname = new URL(request.url).pathname;
  const contentType = response.headers.get("content-type") ?? "";
  if (isStaticAssetPath(pathname) && contentType.includes("text/html")) {
    return new Response("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return response;
};

const handleAppRequest = async (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
) => {
  const { pathname } = new URL(request.url);
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return app.fetch(request, env, ctx);
  }
  if (env.ENVIRONMENT === "production" || env.ENVIRONMENT === "preview") {
    return fetchAssets(request, env);
  }
  return handleDesktopRequest(request, env);
};

const dispatch = async (request: Request, env: Env, ctx: ExecutionContext) => {
  if (
    isPreviewOriginRequest(request, env) ||
    handleLocalPreview(request, env)
  ) {
    return handlePreviewRequest(request, env);
  }
  if (isDesktopOriginRequest(request, env)) {
    return handleDesktopRequest(request, env);
  }
  if (isSiteHostRequest(request, env)) {
    return handleSiteRequest(request, env);
  }
  const localSite =
    env.ENVIRONMENT !== "production"
      ? localSitePath(new URL(request.url).pathname)
      : null;
  if (localSite) return handleSiteRequest(request, env, localSite);
  return handleAppRequest(request, env, ctx);
};

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return dispatch(request, env, ctx);
  },
};

export { BoardDO } from "./boards/BoardDO";
export { CoSAgent } from "./cos/CoSAgent";
export { ComputerDO } from "./computers/ComputerDO";
export type { AppEnv, Env } from "./env";
export { ThreadAgent } from "./thread/ThreadAgent";
export { WorkspaceDO } from "./workspace/WorkspaceDO";
