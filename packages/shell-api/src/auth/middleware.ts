import type { MiddlewareHandler } from "hono";
import { getUserById } from "../db/workspaces";
import type { IUserRow } from "../db/rows";
import type { AppEnv } from "../env";
import {
  createSessionToken,
  hashToken,
  parseCookies,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
} from "./session";

export const resolveSessionUser = async (
  db: D1Database,
  token: string,
): Promise<IUserRow | null> => {
  const hashed = await hashToken(token);
  const row = await db
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`,
    )
    .bind(hashed, Date.now())
    .first<IUserRow>();
  return row ?? null;
};

export const createSessionForUser = async (
  db: D1Database,
  userId: string,
  meta?: { userAgent?: string | null; ip?: string | null },
): Promise<string> => {
  const token = createSessionToken();
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO sessions
        (id, user_id, expires_at, created_at, user_agent, ip, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      await hashToken(token),
      userId,
      now + SESSION_TTL_SECONDS * 1000,
      now,
      meta?.userAgent ?? null,
      meta?.ip ?? null,
      now,
    )
    .run();
  return token;
};

export const authMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = parseCookies(c.req.header("cookie"))[SESSION_COOKIE];
  const user = token ? await resolveSessionUser(c.env.DB, token) : null;
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", user);
  c.set("userId", user.id);
  await next();
};

export const readUser = async (db: D1Database, userId: string) =>
  getUserById(db, userId);
