import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { zValidator } from "@hono/zod-validator";
import { getSignedCookie, setSignedCookie } from "hono/cookie";
import { z } from "zod";
import { imageHeaders } from "./image-headers";
import { isWikimediaUrl, isWikimediaSource } from "./image-url";
import { SAFE_INLINE_MIME, attachmentFilename } from "./attachments";
import {
  zBoardSnapshot,
  zCreateDoc,
  zRenameDoc,
  zShareSettings,
  type IBoardSnapshot,
  type IDocSummary,
} from "@uikit/protocol";
import type { AppEnv, Env } from "./env";
import { authRoutes, getAuthUser } from "./auth";
import { oauthRoutes } from "./oauth";
import { spriteProxy } from "./sprites";
import { searchImages } from "./images";
import {
  insertCommentReply,
  insertCommentThread,
  loadCommentThreads,
  newCommentPayload,
  notifyNewThread,
} from "./comments";

type Role = "owner" | "editor" | "viewer";
type ShareRole = "editor" | "viewer" | "private";
const iconTint = (value: string | undefined) =>
  /^#[0-9a-f]{6}$/i.test(value ?? "")
    ? `?color=${encodeURIComponent(value ?? "")}`
    : "";

const zCommentCreate = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  body: z.string().trim().min(1).max(2000),
  objectId: z.string().max(120).optional(),
  offsetX: z.number().finite().optional(),
  offsetY: z.number().finite().optional(),
});

const zCommentReply = z.object({
  body: z.string().trim().min(1).max(2000),
});

const zAgentContext = z
  .union([z.string().max(100_000), z.record(z.string(), z.unknown())])
  .transform(value =>
    typeof value === "string" ? value : JSON.stringify(value),
  );

const zAgentAttachment = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(300),
  mime: z.string().max(100),
  size: z
    .number()
    .int()
    .nonnegative()
    .max(10 * 1024 * 1024),
});

const zAgentPrompt = z.object({
  message: z.string().trim().min(1).max(32_000),
  context: zAgentContext,
  attachments: z.array(zAgentAttachment).max(5).optional(),
});

const zAgentSteer = z.object({
  message: z.string().trim().min(1).max(32_000),
});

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

const roleFor = async (
  env: Env,
  docId: string,
  user: string,
): Promise<Role | null> => {
  const member = await env.DB.prepare(
    "SELECT m.role FROM doc_members m JOIN docs d ON d.id = m.doc_id WHERE m.doc_id = ? AND m.user_id = ? AND d.deleted_at IS NULL",
  )
    .bind(docId, user)
    .first<{ role: Role }>();
  if (member) return member.role;

  const shared = await env.DB.prepare(
    "SELECT share_role FROM docs WHERE id = ? AND deleted_at IS NULL",
  )
    .bind(docId)
    .first<{ share_role: ShareRole }>();
  if (shared?.share_role === "editor") return "editor";
  if (shared?.share_role === "viewer") return "viewer";
  return null;
};

const requireRole = async (
  c: { env: Env; get: (key: "user") => string },
  docId: string,
  roles: Role[],
) => {
  const role = await roleFor(c.env, docId, c.get("user"));
  if (!role || !roles.includes(role)) {
    throw new HTTPException(403, { message: "Forbidden" });
  }
  return role;
};

const resolveAnonymous = async (
  c: Context<AppEnv>,
): Promise<string | undefined> => {
  const devUser =
    c.env.ENVIRONMENT === "development" ? c.env.DEV_USER_ID : undefined;
  const accessUser =
    c.env.AUTH_MODE === "access"
      ? c.req.header("Cf-Access-Authenticated-User-Email")
      : undefined;
  let user = devUser ?? accessUser;
  if (!user && c.env.SESSION_SECRET) {
    const session = await getSignedCookie(
      c,
      c.env.SESSION_SECRET,
      "uikit_session",
    );
    if (session) user = session;
    if (!user) {
      user = `anon-${crypto.randomUUID()}`;
      await setSignedCookie(c, "uikit_session", user, c.env.SESSION_SECRET, {
        path: "/",
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
  }
  return user;
};

const resolveUser = async (c: Context<AppEnv>): Promise<string | undefined> => {
  const account = await getAuthUser(c);
  return account ? account.id : resolveAnonymous(c);
};

const recordVisit = async (c: Context<AppEnv>, docId: string) => {
  const account = await getAuthUser(c);
  if (!account) return;
  await c.env.DB.prepare(
    `INSERT INTO doc_visits (user_id, doc_id, opened_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, doc_id) DO UPDATE SET opened_at = excluded.opened_at`,
  )
    .bind(account.id, docId, Date.now())
    .run();
};

const routes = new Hono<AppEnv>()
  .get("/api/images/search", async c => {
    const query = c.req.query("q")?.trim() ?? "";
    if (!query || query.length > 160) {
      return c.json({ error: "A search query is required" }, 400);
    }
    const results = await searchImages(query);
    if (results === null) {
      return c.json({ error: "Image search is unavailable" }, 502);
    }
    return c.json({ results });
  })
  .get("/api/images/iconify/:prefix/:name", async c => {
    const prefix = c.req.param("prefix");
    const name = c.req.param("name");
    if (
      !/^[a-z0-9-]+$/i.test(prefix) ||
      !/^[a-z0-9-]+$/i.test(name) ||
      prefix.length > 60 ||
      name.length > 100
    ) {
      return c.json({ error: "Invalid icon id" }, 400);
    }
    const tint = iconTint(c.req.query("color"));
    const response = await fetch(
      `https://api.iconify.design/${prefix}/${name}.svg${tint}`,
      { headers: { Accept: "image/svg+xml", "User-Agent": "uikit-board" } },
    );
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      return c.json({ error: "Icon unavailable" }, 502);
    }
    return new Response(response.body, {
      headers: imageHeaders(contentType),
    });
  })
  .get("/api/images/wikimedia", async c => {
    const source = c.req.query("src");
    if (!source) return c.json({ error: "Missing image source" }, 400);
    if (!isWikimediaSource(source)) {
      return c.json({ error: "Invalid image source" }, 400);
    }
    const url = new URL(source);
    const response = await fetch(url, {
      headers: { Accept: "image/*", "User-Agent": "uikit-board" },
    });
    if (!isWikimediaUrl(response.url || url)) {
      return c.json({ error: "Image unavailable" }, 502);
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      return c.json({ error: "Image unavailable" }, 502);
    }
    return new Response(response.body, {
      headers: imageHeaders(contentType),
    });
  })
  .get("/api/images/openverse/:id", async c => {
    const id = c.req.param("id");
    if (!/^[a-f0-9-]{36}$/i.test(id)) {
      return c.json({ error: "Invalid image id" }, 400);
    }
    const response = await fetch(
      `https://api.openverse.org/v1/images/${encodeURIComponent(id)}/thumb/`,
      { headers: { Accept: "image/*", "User-Agent": "uikit-board" } },
    );
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      return c.json({ error: "Image unavailable" }, 502);
    }
    return new Response(response.body, {
      headers: imageHeaders(contentType),
    });
  })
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
  .get("/api/docs/:id/versions", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    c.header("cache-control", "no-store");
    let rows = await listVersions(c, id);
    if (!rows.results?.length) {
      const account = await getAuthUser(c);
      const snapshot = await readSnapshot(c, id);
      if (account && snapshot) {
        await storeVersion(c, id, account.id, snapshot, "Baseline").catch(
          () => undefined,
        );
        rows = await listVersions(c, id);
      }
    }
    return c.json({
      versions: (rows.results ?? []).map(row => ({
        id: row.id,
        createdAt: row.created_at,
        label: row.label,
        size: row.size,
        author: row.author_email
          ? {
              name: row.author_name,
              email: row.author_email,
            }
          : null,
      })),
    });
  })
  .post("/api/docs/:id/versions", async c => {
    const id = c.req.param("id");
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await requireRole(c, id, ["owner", "editor"]);
    const snapshot = await readSnapshot(c, id);
    if (!snapshot) return c.json({ error: "Snapshot unavailable" }, 404);
    await storeVersion(c, id, account.id, snapshot, "Manual snapshot");
    return c.json({ ok: true }, 201);
  })
  .post("/api/docs/:id/versions/:versionId/restore", async c => {
    const id = c.req.param("id");
    const versionId = c.req.param("versionId");
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await requireRole(c, id, ["owner", "editor"]);
    const version = await c.env.DB.prepare(
      "SELECT r2_key FROM doc_versions WHERE id = ? AND doc_id = ?",
    )
      .bind(versionId, id)
      .first<{ r2_key: string }>();
    if (!version) return c.json({ error: "Version not found" }, 404);
    const object = await c.env.BUCKET.get(version.r2_key);
    if (!object) return c.json({ error: "Version unavailable" }, 404);
    let snapshot: IBoardSnapshot;
    try {
      snapshot = zBoardSnapshot.parse(JSON.parse(await object.text()));
    } catch {
      return c.json({ error: "Invalid version" }, 400);
    }
    const current = await readSnapshot(c, id);
    if (current) {
      await storeVersion(c, id, account.id, current, "Before restore");
    }
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const response = await stub.fetch("https://doc.internal/snapshot", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    if (!response.ok) return c.json({ error: "Restore failed" }, 500);
    await c.env.DB.prepare(
      "UPDATE docs SET title = ?, updated_at = ? WHERE id = ?",
    )
      .bind(snapshot.doc.title, Date.now(), id)
      .run();
    return c.json({ ok: true });
  })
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
  .post("/api/docs/:id/agent/compact", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor"]);
    const stub = c.env.AGENT.get(c.env.AGENT.idFromName(id));
    return stub.fetch("https://agent.internal/compact", {
      method: "POST",
      headers: {
        "x-uikit-user": c.get("user"),
        "x-uikit-doc-id": id,
        "x-uikit-role": role,
      },
    });
  })
  .post("/api/docs/:id/agent/attachments", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const form = await c.req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return c.json({ error: "A file is required" }, 400);
    }
    if (!file.size) {
      return c.json({ error: "File is empty" }, 400);
    }
    if (file.size > 10 * 1024 * 1024) {
      return c.json({ error: "File is too large" }, 413);
    }
    const attachmentId = crypto.randomUUID();
    const key = `agent/${id}/${attachmentId}`;
    await c.env.WORKSPACES.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || "application/octet-stream" },
      customMetadata: { name: file.name, docId: id },
    });
    return c.json({
      attachment: {
        id: attachmentId,
        name: file.name,
        mime: file.type || "application/octet-stream",
        size: file.size,
      },
    });
  })
  .get("/api/docs/:id/agent/attachments/:attachmentId", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const key = `agent/${id}/${c.req.param("attachmentId")}`;
    const object = await c.env.WORKSPACES.get(key);
    if (!object) return c.json({ error: "Attachment not found" }, 404);
    const headers = new Headers();
    const mime = object.httpMetadata?.contentType ?? "application/octet-stream";
    const inline = SAFE_INLINE_MIME.has(mime);
    headers.set("content-type", inline ? mime : "application/octet-stream");
    headers.set("cache-control", "private, no-store");
    headers.set("x-content-type-options", "nosniff");
    headers.set("cross-origin-resource-policy", "same-origin");
    headers.set(
      "content-disposition",
      `${inline ? "inline" : "attachment"}; filename="${attachmentFilename(
        object.customMetadata?.name,
      )}"`,
    );
    return new Response(object.body, { headers });
  })
  .get("/api/docs/:id/agent/socket", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor"]);
    const stub = c.env.AGENT.get(c.env.AGENT.idFromName(id));
    const target = new URL(c.req.url);
    target.protocol = "https:";
    target.hostname = "agent.internal";
    target.pathname = "/socket";
    return stub.fetch(
      new Request(target, {
        headers: {
          Upgrade: "websocket",
          "x-uikit-user": c.get("user"),
          "x-uikit-doc-id": id,
          "x-uikit-role": role,
        },
      }),
    );
  })
  .post("/api/docs/:id/agent/messages/:messageId/applied", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const stub = c.env.AGENT.get(c.env.AGENT.idFromName(id));
    return stub.fetch(
      `https://agent.internal/messages/${encodeURIComponent(
        c.req.param("messageId"),
      )}/applied`,
      { method: "POST", headers: { "x-uikit-doc-id": id } },
    );
  })
  .post("/api/docs/:id/agent/abort", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor"]);
    const stub = c.env.AGENT.get(c.env.AGENT.idFromName(id));
    return stub.fetch("https://agent.internal/abort", {
      method: "POST",
      headers: {
        "x-uikit-user": c.get("user"),
        "x-uikit-doc-id": id,
        "x-uikit-role": role,
      },
    });
  })
  .post(
    "/api/docs/:id/agent/steer",
    zValidator("json", zAgentSteer),
    async c => {
      const id = c.req.param("id");
      const role = await requireRole(c, id, ["owner", "editor"]);
      const stub = c.env.AGENT.get(c.env.AGENT.idFromName(id));
      return stub.fetch("https://agent.internal/steer", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-uikit-user": c.get("user"),
          "x-uikit-doc-id": id,
          "x-uikit-role": role,
        },
        body: JSON.stringify(c.req.valid("json")),
      });
    },
  )
  .get("/api/docs/:id/agent", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor"]);
    c.header("cache-control", "no-store");
    const stub = c.env.AGENT.get(c.env.AGENT.idFromName(id));
    const target = new URL(c.req.url);
    target.protocol = "https:";
    target.hostname = "agent.internal";
    target.pathname = "/";
    return stub.fetch(target, {
      method: "GET",
      headers: {
        "x-uikit-user": c.get("user"),
        "x-uikit-doc-id": id,
        "x-uikit-role": role,
      },
    });
  })
  .post(
    "/api/docs/:id/agent",
    zValidator("json", zAgentPrompt, (result, c) => {
      if (result.success) return;
      const detail = result.error.issues
        .map(issue => `${issue.path.join(".") || "request"}: ${issue.message}`)
        .join("; ");
      return c.json({ error: detail || "Invalid agent request" }, 400);
    }),
    async c => {
      const id = c.req.param("id");
      const role = await requireRole(c, id, ["owner", "editor"]);
      c.header("cache-control", "no-store");
      const stub = c.env.AGENT.get(c.env.AGENT.idFromName(id));
      return stub.fetch("https://agent.internal/", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-uikit-user": c.get("user"),
          "x-uikit-doc-id": id,
          "x-uikit-role": role,
        },
        body: JSON.stringify(c.req.valid("json")),
      });
    },
  )
  .get("/api/docs/:id/comments", async c => {
    const id = c.req.param("id");
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    c.header("cache-control", "no-store");
    return c.json({ threads: await loadCommentThreads(c, id, account.id) });
  })
  .post(
    "/api/docs/:id/comments",
    zValidator("json", zCommentCreate),
    async c => {
      const id = c.req.param("id");
      const account = await getAuthUser(c);
      if (!account) return c.json({ error: "Unauthorized" }, 401);
      await requireRole(c, id, ["owner", "editor", "viewer"]);
      const { x, y, body, objectId, offsetX, offsetY } = c.req.valid("json");
      const now = Date.now();
      const threadId = `cmt-${crypto.randomUUID()}`;
      const messageId = `msg-${crypto.randomUUID()}`;
      await insertCommentThread(c, {
        docId: id,
        threadId,
        messageId,
        x,
        y,
        account,
        now,
        objectId,
        offsetX,
        offsetY,
        body,
      });
      await notifyNewThread(c, id, threadId, account.id, body);
      return c.json(
        {
          thread: newCommentPayload(
            threadId,
            x,
            y,
            now,
            account,
            objectId,
            offsetX,
            offsetY,
            messageId,
            body,
          ),
        },
        201,
      );
    },
  )
  .post(
    "/api/docs/:id/comments/:threadId/messages",
    zValidator("json", zCommentReply),
    async c => {
      const id = c.req.param("id");
      const threadId = c.req.param("threadId");
      const account = await getAuthUser(c);
      if (!account) return c.json({ error: "Unauthorized" }, 401);
      await requireRole(c, id, ["owner", "editor", "viewer"]);
      const thread = await c.env.DB.prepare(
        "SELECT id, created_by FROM comment_threads WHERE id = ? AND doc_id = ?",
      )
        .bind(threadId, id)
        .first<{ id: string; created_by: string }>();
      if (!thread) return c.json({ error: "Comment not found" }, 404);
      const { body } = c.req.valid("json");
      const { now, messageId } = await insertCommentReply(
        c,
        id,
        threadId,
        account,
        thread.created_by,
        body,
      );
      return c.json({
        message: {
          id: messageId,
          body,
          createdAt: now,
          author: {
            id: account.id,
            email: account.email,
            name: account.name,
            picture: account.picture,
          },
        },
      });
    },
  )
  .patch(
    "/api/docs/:id/comments/:threadId",
    zValidator("json", z.object({ resolved: z.boolean() })),
    async c => {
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
      const resolvedAt = c.req.valid("json").resolved ? Date.now() : null;
      await c.env.DB.prepare(
        "UPDATE comment_threads SET resolved_at = ? WHERE id = ?",
      )
        .bind(resolvedAt, threadId)
        .run();
      return c.json({ resolvedAt });
    },
  )
  .delete("/api/docs/:id/comments/:threadId", async c => {
    const id = c.req.param("id");
    const threadId = c.req.param("threadId");
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    const thread = await c.env.DB.prepare(
      "SELECT created_by FROM comment_threads WHERE id = ? AND doc_id = ?",
    )
      .bind(threadId, id)
      .first<{ created_by: string }>();
    if (!thread) return c.json({ error: "Comment not found" }, 404);
    if (thread.created_by !== account.id) {
      return c.json({ error: "Only the author can delete this thread" }, 403);
    }
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM comment_messages WHERE thread_id = ?").bind(
        threadId,
      ),
      c.env.DB.prepare("DELETE FROM comment_threads WHERE id = ?").bind(
        threadId,
      ),
    ]);
    return c.json({ ok: true });
  })
  .get("/api/notifications", async c => {
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    c.header("cache-control", "no-store");
    return c.json(await notificationFeed(c, account.id));
  })
  .post("/api/notifications/read-all", async c => {
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await c.env.DB.prepare(
      "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
    )
      .bind(Date.now(), account.id)
      .run();
    return c.json({ ok: true });
  })
  .post("/api/notifications/:id/read", async c => {
    const account = await getAuthUser(c);
    if (!account) return c.json({ error: "Unauthorized" }, 401);
    await c.env.DB.prepare(
      "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?",
    )
      .bind(Date.now(), c.req.param("id"), account.id)
      .run();
    return c.json({ ok: true });
  })
  .get("/api/docs", async c => {
    c.header("cache-control", "no-store");
    const rows = await c.env.DB.prepare(
      `SELECT d.id, d.title, m.role, d.created_at, d.updated_at, d.thumbnail_key, d.thumbnail_rev, d.thumbnail_updated_at
       FROM docs d
       JOIN doc_members m ON m.doc_id = d.id
       WHERE m.user_id = ? AND d.deleted_at IS NULL
       ORDER BY d.updated_at DESC`,
    )
      .bind(c.get("user"))
      .all<DocRow>();
    const docs: IDocSummary[] = (rows.results ?? []).map(row => ({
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
  .post("/api/docs", zValidator("json", zCreateDoc), async c => {
    const user = c.get("user");
    const title = c.req.valid("json").title ?? "Untitled board";
    const now = Date.now();
    const id = `doc-${crypto.randomUUID()}`;
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO docs (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(id, user, title, now, now),
      c.env.DB.prepare(
        "INSERT INTO doc_members (doc_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)",
      ).bind(id, user, now),
    ]);
    const initial: IBoardSnapshot = {
      doc: {
        version: 1,
        title,
        objects: {},
        connectors: [],
        sizes: {},
        order: [],
      },
      positions: {},
    };
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const initialized = await stub.fetch("https://doc.internal/snapshot", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(initial),
    });
    if (!initialized.ok) {
      await c.env.DB.prepare("DELETE FROM docs WHERE id = ?").bind(id).run();
      await c.env.DB.prepare("DELETE FROM doc_members WHERE doc_id = ?")
        .bind(id)
        .run();
      return c.json({ error: "Could not initialize document" }, 500);
    }
    await storeVersion(c, id, user, initial, "Created").catch(() => undefined);
    return c.json(
      { doc: { id, title, role: "owner", createdAt: now, updatedAt: now } },
      201,
    );
  })
  .post("/api/docs/:id/duplicate", async c => {
    const sourceId = c.req.param("id");
    const user = c.get("user");
    await requireRole(c, sourceId, ["owner", "editor"]);
    const source = await readSnapshot(c, sourceId);
    if (!source) return c.json({ error: "Snapshot unavailable" }, 404);
    const id = `doc-${crypto.randomUUID()}`;
    const title = `${source.doc.title} copy`.slice(0, 200);
    const snapshot = await copyBoardAssets(c.env, sourceId, id, source);
    snapshot.doc.title = title;
    const now = Date.now();
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO docs (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(id, user, title, now, now),
      c.env.DB.prepare(
        "INSERT INTO doc_members (doc_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)",
      ).bind(id, user, now),
    ]);
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const initialized = await stub.fetch("https://doc.internal/snapshot", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    if (!initialized.ok) {
      await c.env.DB.prepare("DELETE FROM docs WHERE id = ?").bind(id).run();
      await c.env.DB.prepare("DELETE FROM doc_members WHERE doc_id = ?")
        .bind(id)
        .run();
      return c.json({ error: "Could not duplicate board" }, 500);
    }
    await storeVersion(c, id, user, snapshot, "Duplicated").catch(
      () => undefined,
    );
    return c.json(
      {
        doc: {
          id,
          title,
          role: "owner",
          createdAt: now,
          updatedAt: now,
        },
      },
      201,
    );
  })
  .get("/api/docs/:id", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor", "viewer"]);
    c.header("cache-control", "no-store");
    const row = await c.env.DB.prepare(
      `SELECT id, title, created_at, updated_at
       FROM docs
       WHERE id = ? AND deleted_at IS NULL`,
    )
      .bind(id)
      .first<Omit<DocRow, "role">>();
    if (!row) return c.json({ error: "Not found" }, 404);
    await recordVisit(c, id);
    return c.json({
      doc: {
        id: row.id,
        title: row.title,
        role,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      } satisfies IDocSummary,
    });
  })
  .patch("/api/docs/:id", zValidator("json", zRenameDoc), async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const now = Date.now();
    const title = c.req.valid("json").title;
    await c.env.DB.prepare(
      "UPDATE docs SET title = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(title, now, id)
      .run();
    const stub = c.env.DOCS.get(c.env.DOCS.idFromName(id));
    const current = await stub.fetch("https://doc.internal/snapshot");
    if (current.ok) {
      const data = (await current.json()) as { snapshot?: IBoardSnapshot };
      if (data.snapshot) {
        data.snapshot.doc.title = title;
        await stub.fetch("https://doc.internal/snapshot", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data.snapshot),
        });
      }
    }
    return c.json({ ok: true, updatedAt: now });
  })
  .delete("/api/docs/:id", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner"]);
    const row = await c.env.DB.prepare(
      "SELECT thumbnail_key FROM docs WHERE id = ?",
    )
      .bind(id)
      .first<{ thumbnail_key: string | null }>();
    await c.env.DB.prepare(
      "UPDATE docs SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(Date.now(), Date.now(), id)
      .run();
    if (row?.thumbnail_key) await c.env.BUCKET.delete(row.thumbnail_key);
    return c.json({ ok: true });
  })
  .post("/api/docs/:id/thumbnail", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const type = thumbnailType(c.req.header("content-type") ?? "");
    if (!type) return c.json({ error: "Unsupported thumbnail type" }, 400);
    const body = await c.req.arrayBuffer();
    if (!body.byteLength || body.byteLength > 2 * 1024 * 1024) {
      return c.json({ error: "Invalid thumbnail size" }, 400);
    }
    const rev = await storeThumbnail(c.env, id, type, body);
    return c.json({ rev, updatedAt: rev });
  })
  .get("/api/docs/:id/thumbnail", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor", "viewer"]);
    const row = await c.env.DB.prepare(
      "SELECT thumbnail_key FROM docs WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(id)
      .first<{ thumbnail_key: string | null }>();
    if (!row?.thumbnail_key) return c.json({ error: "Not found" }, 404);
    const object = await c.env.BUCKET.get(row.thumbnail_key);
    if (!object) return c.json({ error: "Not found" }, 404);
    return new Response(object.body, {
      headers: {
        "content-type": object.httpMetadata?.contentType ?? "image/webp",
        "cache-control": "private, max-age=31536000, immutable",
      },
    });
  })
  .get("/api/docs/:id/share", async c => {
    const id = c.req.param("id");
    const role = await requireRole(c, id, ["owner", "editor", "viewer"]);
    c.header("cache-control", "no-store");
    const row = await c.env.DB.prepare(
      "SELECT share_role FROM docs WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(id)
      .first<{ share_role: ShareRole }>();
    if (!row) return c.json({ error: "Not found" }, 404);
    return c.json({ shareRole: row.share_role, role });
  })
  .patch("/api/docs/:id/share", zValidator("json", zShareSettings), async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner"]);
    await c.env.DB.prepare(
      "UPDATE docs SET share_role = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
    )
      .bind(c.req.valid("json").shareRole, Date.now(), id)
      .run();
    return c.json({ ok: true });
  })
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
  .post("/api/docs/:id/assets", async c => {
    const id = c.req.param("id");
    await requireRole(c, id, ["owner", "editor"]);
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || !file.type.startsWith("image/")) {
      return c.json({ error: "Expected an image file" }, 400);
    }
    if (file.size > 10 * 1024 * 1024) {
      return c.json({ error: "Image exceeds 10MiB" }, 413);
    }
    const assetId = crypto.randomUUID();
    const key = `docs/${id}/${assetId}`;
    await c.env.BUCKET.put(key, file.stream(), {
      httpMetadata: { contentType: file.type },
      customMetadata: { docId: id, uploadedBy: c.get("user") },
    });
    return c.json({ id: assetId, url: `/api/assets/${id}/${assetId}` }, 201);
  })
  .get("/api/assets/:docId/:assetId", async c => {
    const docId = c.req.param("docId");
    await requireRole(c, docId, ["owner", "editor", "viewer"]);
    const key = `docs/${docId}/${c.req.param("assetId")}`;
    const object = await c.env.BUCKET.get(key);
    if (!object) return c.json({ error: "Not found" }, 404);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("cache-control", "private, max-age=31536000, immutable");
    headers.set("x-content-type-options", "nosniff");
    headers.set("cross-origin-resource-policy", "same-origin");
    headers.set(
      "content-security-policy",
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    );
    return new Response(object.body, { headers });
  });

const thumbnailType = (value: string): "image/webp" | "image/png" | null =>
  value === "image/webp" || value === "image/png" ? value : null;

const storeThumbnail = async (
  env: Env,
  id: string,
  type: "image/webp" | "image/png",
  body: ArrayBuffer,
) => {
  const rev = Date.now();
  const ext = type === "image/png" ? "png" : "webp";
  const key = `thumbnails/${id}/${rev}.${ext}`;
  const old = await env.DB.prepare(
    "SELECT thumbnail_key FROM docs WHERE id = ?",
  )
    .bind(id)
    .first<{ thumbnail_key: string | null }>();
  await env.BUCKET.put(key, body, { httpMetadata: { contentType: type } });
  await env.DB.prepare(
    "UPDATE docs SET thumbnail_key = ?, thumbnail_rev = ?, thumbnail_updated_at = ? WHERE id = ?",
  )
    .bind(key, rev, rev, id)
    .run();
  if (old?.thumbnail_key && old.thumbnail_key !== key) {
    await env.BUCKET.delete(old.thumbnail_key);
  }
  return rev;
};

const VERSION_INTERVAL = 5 * 60 * 1000;
const MAX_VERSIONS = 50;

const copyBoardAssets = async (
  env: Env,
  sourceId: string,
  targetId: string,
  snapshot: IBoardSnapshot,
) => {
  const raw = JSON.stringify(snapshot);
  const pattern = /\/api\/assets\/[^/]+\/([^/"']+)/g;
  const assetIds = [
    ...new Set([...raw.matchAll(pattern)].map(match => match[1])),
  ]
    .filter((id): id is string => Boolean(id))
    .slice(0, 100);
  for (const assetId of assetIds) {
    const object = await env.BUCKET.get(`docs/${sourceId}/${assetId}`);
    if (!object) continue;
    await env.BUCKET.put(`docs/${targetId}/${assetId}`, object.body, {
      httpMetadata: object.httpMetadata,
      customMetadata: { ...object.customMetadata, docId: targetId },
    });
  }
  return JSON.parse(
    raw.replaceAll(`/api/assets/${sourceId}/`, `/api/assets/${targetId}/`),
  ) as IBoardSnapshot;
};

type NotificationRow = {
  id: string;
  doc_id: string;
  thread_id: string;
  kind: string;
  body: string;
  created_at: number;
  read_at: number | null;
  title: string;
  actor_name: string | null;
  actor_email: string | null;
  actor_picture: string | null;
};

const unreadNotificationCount = async (c: Context<AppEnv>, userId: string) => {
  const row = await c.env.DB.prepare(
    `SELECT count(*) AS count FROM notifications n
     JOIN docs d ON d.id = n.doc_id AND d.deleted_at IS NULL
     JOIN doc_members m ON m.doc_id = n.doc_id AND m.user_id = n.user_id
     WHERE n.user_id = ? AND n.read_at IS NULL`,
  )
    .bind(userId)
    .first<{ count: number }>();
  return row?.count ?? 0;
};

const notificationFeed = async (c: Context<AppEnv>, userId: string) => {
  const rows = await c.env.DB.prepare(
    `SELECT n.id, n.doc_id, n.thread_id, n.kind, n.body, n.created_at, n.read_at,
            d.title, u.name AS actor_name, u.email AS actor_email, u.picture AS actor_picture
     FROM notifications n
     JOIN docs d ON d.id = n.doc_id AND d.deleted_at IS NULL
     JOIN doc_members m ON m.doc_id = n.doc_id AND m.user_id = n.user_id
     LEFT JOIN users u ON u.id = n.actor_id
     WHERE n.user_id = ?
     ORDER BY n.created_at DESC
     LIMIT 30`,
  )
    .bind(userId)
    .all<NotificationRow>();
  return {
    unread: await unreadNotificationCount(c, userId),
    notifications: (rows.results ?? []).map(row => ({
      id: row.id,
      docId: row.doc_id,
      threadId: row.thread_id,
      kind: row.kind,
      body: row.body,
      createdAt: row.created_at,
      read: Boolean(row.read_at),
      docTitle: row.title,
      actor: row.actor_email
        ? {
            name: row.actor_name,
            email: row.actor_email,
            picture: row.actor_picture,
          }
        : null,
    })),
  };
};

const readSnapshot = async (c: Context<AppEnv>, docId: string) => {
  const stub = c.env.DOCS.get(c.env.DOCS.idFromName(docId));
  const response = await stub.fetch("https://doc.internal/snapshot");
  if (!response.ok) return null;
  const data = (await response.json()) as { snapshot?: IBoardSnapshot };
  return data.snapshot ?? null;
};

const pruneVersions = async (env: Env, docId: string) => {
  const stale = await env.DB.prepare(
    `SELECT id, r2_key FROM doc_versions WHERE doc_id = ?
     ORDER BY created_at DESC LIMIT -1 OFFSET ?`,
  )
    .bind(docId, MAX_VERSIONS)
    .all<{ id: string; r2_key: string }>();
  for (const version of stale.results ?? []) {
    await env.BUCKET.delete(version.r2_key);
    await env.DB.prepare("DELETE FROM doc_versions WHERE id = ?")
      .bind(version.id)
      .run();
  }
};

const storeVersion = async (
  c: Context<AppEnv>,
  docId: string,
  userId: string,
  snapshot: IBoardSnapshot,
  label: string | null,
) => {
  const id = `ver-${crypto.randomUUID()}`;
  const key = `versions/${docId}/${id}.json`;
  const body = JSON.stringify(snapshot);
  await c.env.BUCKET.put(key, body, {
    httpMetadata: { contentType: "application/json" },
  });
  await c.env.DB.prepare(
    `INSERT INTO doc_versions (id, doc_id, created_by, created_at, label, r2_key, size)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, docId, userId, Date.now(), label, key, body.length)
    .run();
  await pruneVersions(c.env, docId);
};

const maybeStoreVersion = async (
  c: Context<AppEnv>,
  docId: string,
  userId: string,
) => {
  const latest = await c.env.DB.prepare(
    "SELECT created_at FROM doc_versions WHERE doc_id = ? ORDER BY created_at DESC LIMIT 1",
  )
    .bind(docId)
    .first<{ created_at: number }>();
  if (latest && Date.now() - latest.created_at < VERSION_INTERVAL) return;
  const snapshot = await readSnapshot(c, docId);
  if (!snapshot) return;
  await storeVersion(c, docId, userId, snapshot, null);
};

const listVersions = async (c: Context<AppEnv>, docId: string) =>
  c.env.DB.prepare(
    `SELECT v.id, v.created_at, v.label, v.size,
            u.name AS author_name, u.email AS author_email
     FROM doc_versions v LEFT JOIN users u ON u.id = v.created_by
     WHERE v.doc_id = ? ORDER BY v.created_at DESC`,
  )
    .bind(docId)
    .all<{
      id: string;
      created_at: number;
      label: string | null;
      size: number;
      author_name: string | null;
      author_email: string | null;
    }>();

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
