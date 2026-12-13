import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { zValidator } from "@hono/zod-validator";
import { zBoardSnapshot, type IDocSummary } from "@uikit/protocol";
import type { AppEnv, Env } from "./env";
import { authRoutes, getAuthUser } from "./auth";
import { requireRole, resolveUser, type Role } from "./authz";
import { maybeStoreVersion } from "./versions";
import { oauthRoutes } from "./oauth";
import { spriteProxy } from "./sprites";
import { agentRoutes } from "./routes/agent";
import { docRoutes } from "./routes/docs";
import { versionRoutes } from "./routes/versions";
import { assetRoutes } from "./routes/assets";
import { imageRoutes } from "./routes/images";
import { commentRoutes } from "./routes/comments";
import { notificationRoutes } from "./routes/notifications";

type DocRow = {
  id: string;
  title: string;
  role: Role;
  created_at: number;
  updated_at: number;
  thumbnail_key: string | null;
  thumbnail_rev: number | null;
  thumbnail_updated_at: number | null;
};

const allowedOrigins = (env: Env) =>
  (env.APP_ORIGIN ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

const routes = new Hono<AppEnv>()
  .route("/", imageRoutes)
  .get("/api/recent", async c => {
    const account = await getAuthUser(c);
    if (!account) return c.json({ docs: [] });
    const rows = await c.env.DB.prepare(
      `SELECT d.id, d.title, d.created_at, d.updated_at, d.thumbnail_key,
              d.thumbnail_rev, d.thumbnail_updated_at,
              COALESCE(m.role,
                CASE d.share_role
                  WHEN 'editor' THEN 'editor'
                  WHEN 'viewer' THEN 'viewer'
                END
              ) AS role
       FROM doc_visits v
       JOIN docs d ON d.id = v.doc_id
       LEFT JOIN doc_members m ON m.doc_id = d.id AND m.user_id = v.user_id
       WHERE v.user_id = ? AND d.deleted_at IS NULL
       ORDER BY v.opened_at DESC
       LIMIT 24`,
    )
      .bind(account.id)
      .all<DocRow>();
    const docs: IDocSummary[] = (rows.results ?? [])
      .filter(row => row.role)
      .map(row => ({
        id: row.id,
        title: row.title,
        role: row.role,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        thumbnailRev: row.thumbnail_rev ?? undefined,
        thumbnailUpdatedAt: row.thumbnail_updated_at ?? undefined,
      }));
    return c.json({ docs });
  })
  .post("/api/docs/:id/comments/:threadId/read", async c => {
    const id = c.req.param("id");
    const threadId = c.req.param("threadId");
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    const thread = await c.env.DB.prepare(
      "SELECT id FROM comment_threads WHERE id = ? AND doc_id = ?",
    )
      .bind(threadId, id)
      .first<{ id: string }>();
    if (!thread) return c.json({ error: "Comment not found" }, 404);
    const now = Date.now();
    await c.env.DB.prepare(
      `INSERT INTO comment_reads (user_id, thread_id, read_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, thread_id) DO UPDATE SET read_at = excluded.read_at`,
    )
      .bind(account.id, threadId, now)
      .run();
    return c.json({ readAt: now });
  })
  .route("/", versionRoutes)
  .all("/api/docs/:id/preview/:port/*", async c => {
    const id = c.req.param("id");
    const port = Number(c.req.param("port"));
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      return c.json({ error: "Invalid preview port" }, 400);
    }
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    if (!c.env.SPRITE_TOKEN) {
      return c.json({ error: "Sprites is not configured" }, 503);
    }
    const path = new URL(c.req.url).pathname.replace(
      `/api/docs/${id}/preview/${port}`,
      "",
    );
    return spriteProxy(c.env, id, c.req.raw, path || "/", port);
  })
  .route("/", agentRoutes)
  .route("/", commentRoutes)
  .route("/", notificationRoutes)
  .route("/", docRoutes)
  .get("/api/docs/:id/snapshot", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const response = await stub.fetch("https://doc.internal/snapshot");
    return new Response(response.body, {
      status: response.status,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    });
  })
  .get("/api/docs/:id/ws", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor", "viewer"]);
    if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
      return c.json({ error: "Expected a WebSocket upgrade" }, 400);
    }
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-uikit-role", role);
    headers.set("x-uikit-user", c.get("user"));
    await setPresenceIdentity(c, headers);
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    return stub.fetch(
      new Request("https://doc.internal/ws", {
        method: "GET",
        headers,
      }),
    );
  })
  .put(
    "/api/docs/:id/snapshot",
    zValidator("json", zBoardSnapshot),
    async c => {
      const id = c.req.param("id");
      await requireRole(c, id, ["owner", "editor"]);
      const parsed = c.req.valid("json");
      const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      const ifMatch = c.req.header("if-match");
      if (ifMatch) headers["if-match"] = ifMatch;
      const response = await stub.fetch("https://doc.internal/snapshot", {
        method: "PUT",
        headers,
        body: JSON.stringify(parsed),
      });
      if (!response.ok) {
        return new Response(response.body, {
          status: response.status,
          headers: { "content-type": "application/json" },
        });
      }
      await c.env.DB.prepare(
        "UPDATE docs SET title = ?, updated_at = ? WHERE id = ?",
      )
        .bind(parsed.doc.title, Date.now(), id)
        .run();
      await maybeStoreVersion(c, id, c.get("user")).catch(() => undefined);
      return new Response(response.body, {
        status: response.status,
        headers: { "content-type": "application/json" },
      });
    },
  )
  .route("/", assetRoutes);

const setPresenceIdentity = async (c: Context<AppEnv>, headers: Headers) => {
  const account = await getAuthUser(c);
  if (!account) return;
  headers.set(
    "x-uikit-name",
    account.name?.trim() || account.email.split("@")[0],
  );
  if (account.picture) headers.set("x-uikit-picture", account.picture);
};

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
