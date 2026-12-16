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

const handleAppRequest = (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
) => {
  const { pathname } = new URL(request.url);
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return app.fetch(request, env, ctx);
  }
  if (env.ENVIRONMENT !== "production") {
    return handleDesktopRequest(request, env);
  }
  return env.ASSETS.fetch(request);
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

export { CoSAgent } from "./cos/CoSAgent";
export { ComputerDO } from "./computers/ComputerDO";
export type { AppEnv, Env } from "./env";
export { ThreadAgent } from "./thread/ThreadAgent";
export { WorkspaceDO } from "./workspace/WorkspaceDO";
