import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import type { AppEnv, Env } from "./env";
import { authRoutes } from "./auth/routes";
import { resolveUser } from "./authz";
import { oauthRoutes } from "./oauth";
import { agentRoutes } from "./routes/agent";
import { boardRoutes } from "./routes/board";
import { docRoutes } from "./routes/docs";
import { versionRoutes } from "./routes/versions";
import { assetRoutes } from "./routes/assets";
import { imageRoutes } from "./routes/images";
import { commentRoutes } from "./routes/comments";
import { notificationRoutes } from "./routes/notifications";

const allowedOrigins = (env: Env) =>
  (env.APP_ORIGIN ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

const routes = new Hono<AppEnv>()
  .route("/", boardRoutes)
  .route("/", imageRoutes)
  .route("/", versionRoutes)
  .route("/", agentRoutes)
  .route("/", commentRoutes)
  .route("/", notificationRoutes)
  .route("/", docRoutes)
  .route("/", assetRoutes);

const app = new Hono<AppEnv>()
  .use(
    "/api/*",
    cors({
      origin: (origin, c) =>
        origin && allowedOrigins(c.env).includes(origin) ? origin : null,
      allowHeaders: ["Content-Type", "Cf-Access-Jwt-Assertion"],
      allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      credentials: true,
    }),
  )
  .get("/api/health", c => c.json({ ok: true }))
  .get("/api/auth/callback/google", c => {
    c.header("cache-control", "no-store");
    const url = new URL(c.req.url);
    url.pathname = "/api/auth/oauth/google/callback";
    return c.redirect(url.toString());
  })
  .route("/api/auth", authRoutes)
  .route("/api/auth/oauth", oauthRoutes)
  .use("/api/*", async (c, next) => {
    const user = await resolveUser(c);
    if (!user) return c.json({ error: "Auth not configured" }, 500);
    c.set("user", user);
    await next();
  })
  .route("/", routes)
  .onError((error, c) => {
    if (error instanceof HTTPException) {
      return c.json({ error: error.message }, error.status);
    }
    console.error(error);
    return c.json({ error: "Internal server error" }, 500);
  });

export { app };
export type AppType = typeof app;
