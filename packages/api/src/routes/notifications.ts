import { Hono } from "hono";
import type { Context } from "hono";
import { getAuthUser } from "../auth/session";
import type { AppEnv } from "../env";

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

export const notificationRoutes = new Hono<AppEnv>()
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
  });
