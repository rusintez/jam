import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { SAFE_INLINE_MIME, attachmentFilename } from "../attachments";
import { requireRole } from "../authz";
import type { AppEnv } from "../env";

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

export const agentRoutes = new Hono<AppEnv>()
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
  );
