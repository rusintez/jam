import { app } from "./app";
import { isDesktopOriginRequest } from "./workspaces/desktop-auth";
import { handlePreviewRequest } from "./artifacts/preview";
import { isPreviewOriginRequest } from "./artifacts/config";
import { handleDesktopRequest } from "./workspaces/desktop";
import type { Env } from "./env";

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const { pathname } = new URL(request.url);
    if (
      isPreviewOriginRequest(request, env) ||
      (env.ENVIRONMENT !== "production" && pathname.startsWith("/p/"))
    ) {
      return handlePreviewRequest(request, env);
    }
    if (isDesktopOriginRequest(request, env)) {
      return handleDesktopRequest(request, env);
    }
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return app.fetch(request, env, ctx);
    }
    if (env.ENVIRONMENT !== "production") {
      return handleDesktopRequest(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
export { app };
export { CoSAgent } from "./cos/CoSAgent";
export { ComputerDO } from "./computers/ComputerDO";
export type { AppEnv, Env } from "./env";
export { ThreadAgent } from "./thread/ThreadAgent";
export { WorkspaceDO } from "./workspace/WorkspaceDO";
