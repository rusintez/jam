import { Hono } from "hono";
import type { AppEnv } from "../env";
import { createMcpToken, listMcpTokens, revokeMcpToken } from "../mcp/auth";
import { ShellServiceError } from "../mcp/service/core";

export const mcpTokens = new Hono<AppEnv>();

mcpTokens.get("/", async c => {
  const user = c.get("user");
  return c.json(await listMcpTokens(c.env, user));
});

mcpTokens.post("/", async c => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => ({}))) as { name?: string };
  try {
    return c.json(await createMcpToken(c.env, user, body.name), 201);
  } catch (error) {
    if (error instanceof ShellServiceError) {
      return c.json({ error: error.message }, error.status === 401 ? 401 : 400);
    }
    throw error;
  }
});

mcpTokens.delete("/:id", async c => {
  const user = c.get("user");
  return c.json(await revokeMcpToken(c.env, user, c.req.param("id")));
});
