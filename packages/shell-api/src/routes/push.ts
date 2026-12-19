import { Hono } from "hono";
import {
  zPushSubscribeInput,
  zPushSubscribeResult,
  zPushTestInput,
  zPushTestResult,
} from "../contracts";
import { getWorkspaceAccess } from "../db/workspaces";
import type { AppEnv } from "../env";
import {
  getPushConfig,
  removePushSubscription,
  sendTestPush,
  upsertPushSubscription,
} from "../push/store";

export const push = new Hono<AppEnv>();

push.get("/config", c => c.json(getPushConfig(c.env)));

push.post("/subscribe", async c => {
  const parsed = zPushSubscribeInput.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json({ error: "Invalid subscription" }, 400);
  try {
    const id = await upsertPushSubscription(
      c.env,
      c.get("userId"),
      parsed.data,
    );
    return c.json(zPushSubscribeResult.parse({ ok: true, id }), 201);
  } catch (error) {
    return c.json(
      { error: error instanceof Error ? error.message : "Subscription failed" },
      400,
    );
  }
});

push.post("/unsubscribe", async c => {
  const body = (await c.req.json().catch(() => ({}))) as { endpoint?: string };
  if (!body.endpoint) return c.json({ error: "Endpoint is required" }, 400);
  await removePushSubscription(c.env, c.get("userId"), body.endpoint);
  return c.json({ ok: true });
});

push.post("/test", async c => {
  const parsed = zPushTestInput.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: "Invalid workspace" }, 400);
  const workspaceId = parsed.data.workspaceId;
  if (workspaceId) {
    const access = await getWorkspaceAccess(
      c.env.DB,
      c.get("userId"),
      workspaceId,
    );
    if (!access) return c.json({ error: "Forbidden" }, 403);
  }
  const result = await sendTestPush(c.env, c.get("userId"), workspaceId);
  return c.json(zPushTestResult.parse(result));
});
