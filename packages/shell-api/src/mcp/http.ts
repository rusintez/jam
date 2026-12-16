import { createMcpHandler } from "agents/mcp/server";
import type { Env } from "../env";
import { resolveMcpActor } from "./auth";
import { createShellMcpServer } from "./server";

const unauthorized = () =>
  new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: {
      "content-type": "application/json",
      "www-authenticate": 'Bearer realm="shell"',
    },
  });

export const handleMcpRequest = async (request: Request, env: Env) => {
  const actor = await resolveMcpActor(env, request);
  if (!actor) return unauthorized();
  const pathname = new URL(request.url).pathname;
  const hostname = new URL(request.url).hostname;
  const handler = createMcpHandler(() => createShellMcpServer(env, actor), {
    route: pathname,
    allowedHostnames: [hostname],
    allowedOriginHostnames: [hostname],
  });
  return handler.fetch(request);
};
