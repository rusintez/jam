import {
  parseCookies,
  SESSION_COOKIE,
  createSessionToken,
  hashToken,
} from "../auth/session";
import { resolveSessionUser } from "../auth/middleware";
import type { IUserRow } from "../db/rows";
import type { Env } from "../env";
import { authOrigin, type IMcpActor } from "./service/core";

export type IMcpTokenSummary = {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
};

export const createMcpToken = async (
  env: Env,
  actor: IMcpActor,
  rawName?: string,
) => {
  const name = rawName?.trim() || "MCP client";
  if (name.length > 80)
    throw new Error("Token name must be 80 characters or fewer");
  const token = `shmc_${createSessionToken()}`;
  const id = `mcp-${crypto.randomUUID()}`;
  const createdAt = Date.now();
  await env.DB.prepare(
    "INSERT INTO mcp_tokens (id, user_id, name, token_hash, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, NULL)",
  )
    .bind(id, actor.id, name, await hashToken(token), createdAt)
    .run();
  return {
    id,
    name,
    createdAt,
    lastUsedAt: null,
    token,
    url: `${authOrigin(env)}/api/mcp`,
  };
};

export const listMcpTokens = async (env: Env, actor: IMcpActor) => {
  const rows = await env.DB.prepare(
    "SELECT id, name, created_at, last_used_at FROM mcp_tokens WHERE user_id = ? ORDER BY created_at DESC",
  )
    .bind(actor.id)
    .all<{
      id: string;
      name: string;
      created_at: number;
      last_used_at: number | null;
    }>();
  return rows.results.map(row => ({
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));
};

export const revokeMcpToken = async (
  env: Env,
  actor: IMcpActor,
  tokenId: string,
) => {
  const result = await env.DB.prepare(
    "DELETE FROM mcp_tokens WHERE id = ? AND user_id = ?",
  )
    .bind(tokenId, actor.id)
    .run();
  return { revoked: result.meta.changes > 0, id: tokenId };
};

const bearerToken = (request: Request) => {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1]?.trim() : null;
};

const resolveTokenActor = async (env: Env, token: string) => {
  const hashed = await hashToken(token);
  const row = await env.DB.prepare(
    `SELECT t.id AS token_id, u.id, u.email, u.name, u.picture
     FROM mcp_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ?`,
  )
    .bind(hashed)
    .first<IUserRow & { token_id: string }>();
  if (!row) return null;
  await env.DB.prepare("UPDATE mcp_tokens SET last_used_at = ? WHERE id = ?")
    .bind(Date.now(), row.token_id)
    .run();
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture,
  } satisfies IUserRow;
};

export const resolveMcpActor = async (
  env: Env,
  request: Request,
): Promise<IUserRow | null> => {
  const bearer = bearerToken(request);
  if (bearer) return resolveTokenActor(env, bearer);
  const cookie = parseCookies(request.headers.get("cookie"))[SESSION_COOKIE];
  if (!cookie) return null;
  return resolveSessionUser(env.DB, cookie);
};
