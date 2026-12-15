import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { getAuthUser } from "../auth/session";
import { requireRole } from "../authz";
import {
  insertCommentReply,
  insertCommentThread,
  loadCommentThreads,
} from "../comments/queries";
import { newCommentPayload } from "../comments/mappers";
import { notifyNewThread } from "../comments/notifications";
import type { AppEnv } from "../env";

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

export const commentRoutes = new Hono<AppEnv>()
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
  });
