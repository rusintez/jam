import { onboarding } from "./routes/onboarding";
import { connect } from "./routes/connect";
import { setup } from "./routes/setup";
import { microsoftConnect } from "./routes/connect-microsoft";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { authMiddleware } from "./auth/middleware";
import type { AppEnv, Env } from "./env";
import { oauthRoutes } from "./auth/oauth";
import { files } from "./routes/files";
import { push } from "./routes/push";
import { speech } from "./routes/speech";
import { artifacts } from "./routes/artifacts";
import { boards } from "./routes/boards";
import { publicBoards } from "./routes/public-boards";
import { auditRoutes } from "./routes/audit";
import { projects } from "./routes/projects";
import { resources } from "./routes/resources";
import { sandboxes } from "./routes/sandboxes";
import { schedules } from "./routes/schedules";
import { skills } from "./routes/skills";
import { styleGuides } from "./routes/style-guides";
import { sites } from "./routes/sites";
import { team } from "./routes/team";
import { invites } from "./routes/invites";
import { mcpTokens } from "./routes/mcp-tokens";
import { handleMcpRequest } from "./mcp/http";
import { shell } from "./routes/shell";
import { workspaces } from "./routes/workspaces";

const allowedOrigins = (env: Env) =>
  (env.SHELL_APP_ORIGIN ?? "http://localhost:5175")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

const app = new Hono<AppEnv>()
  .use(
    "/api/*",
    cors({
      origin: (origin, c) =>
        origin && allowedOrigins(c.env).includes(origin) ? origin : null,
      allowHeaders: [
        "Content-Type",
        "Authorization",
        "Mcp-Protocol-Version",
        "Mcp-Session-Id",
        "If-Match",
      ],
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    }),
  )
  .get("/api/health", c => c.json({ ok: true }))
  .all("/api/mcp", c => handleMcpRequest(c.req.raw, c.env))
  .all("/api/mcp/", c => handleMcpRequest(c.req.raw, c.env))
  .route("/api/auth", oauthRoutes)
  .route("/api/invites", invites)
  .route("/api/public/boards", publicBoards)
  .use("/api/shell/*", authMiddleware)
  .route("/api/shell/mcp-tokens", mcpTokens)
  .route("/api/shell/push", push)
  .route("/api/shell/speech", speech)
  .route("/api/shell/connect", connect)
  .route("/api/shell/connect", microsoftConnect)
  .route("/api/shell", files)
  .route("/api/shell", sandboxes)
  .route("/api/shell", schedules)
  .route("/api/shell", skills)
  .route("/api/shell", styleGuides)
  .route("/api/shell", sites)
  .route("/api/shell", projects)
  .route("/api/shell", resources)
  .route("/api/shell", artifacts)
  .route("/api/shell", boards)
  .route("/api/shell", auditRoutes)
  .route("/api/shell", team)
  .route("/api/shell", onboarding)
  .route("/api/shell", setup)
  .route("/api/shell", workspaces)
  .route("/api/shell", shell)
  .notFound(c => c.json({ error: "Not found" }, 404))
  .onError((error, c) => {
    console.error(
      "shell api error",
      error instanceof Error ? error.stack : error,
    );
    return c.json({ error: "Internal server error" }, 500);
  });

export { app };
export type AppType = typeof app;
