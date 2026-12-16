import type { MiddlewareHandler } from "hono";
import { getUserByEmail, getUserById } from "../db/workspaces";
import type { IUserRow } from "../db/rows";
import type { AppEnv } from "../env";
import {
  createSessionToken,
  hashToken,
  parseCookies,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sessionCookie,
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
): Promise<string> => {
  const token = createSessionToken();
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    )
    .bind(await hashToken(token), userId, now + SESSION_TTL_SECONDS * 1000, now)
    .run();
  return token;
};

const devDefaultEmail = (env: AppEnv["Bindings"]) =>
  env.SHELL_DEV_USER_EMAIL || "avery@acme.test";

export const authMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const isDev = c.env.ENVIRONMENT !== "production";
  const token = parseCookies(c.req.header("cookie"))[SESSION_COOKIE];
  let user = token ? await resolveSessionUser(c.env.DB, token) : null;
  if (!user && isDev) {
    const devUser = await getUserByEmail(c.env.DB, devDefaultEmail(c.env));
    if (devUser) {
      const nextToken = await createSessionForUser(c.env.DB, devUser.id);
      c.header("Set-Cookie", sessionCookie(nextToken));
      user = devUser;
    }
  }
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", user);
  c.set("userId", user.id);
  await next();
};

export const readUser = async (db: D1Database, userId: string) =>
  getUserById(db, userId);
