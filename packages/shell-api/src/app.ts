import { Hono } from "hono";
import { cors } from "hono/cors";
import type { AppEnv, Env } from "./env";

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
      allowHeaders: ["Content-Type"],
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    }),
  )
  .get("/api/health", c => c.json({ ok: true }))
  .notFound(c => c.json({ error: "Not found" }, 404))
  .onError((_error, c) => c.json({ error: "Internal server error" }, 500));

export { app };
export type AppType = typeof app;
