import {
  deleteCookie,
  getCookie,
  getSignedCookie,
  setCookie,
} from "hono/cookie";
import type { Env } from "../env";
import {
  SESSION_COOKIE,
  SESSION_DAYS,
  type AuthContext,
  type AuthUser,
} from "./types";

export const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer))
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");

export const hashToken = async (value: string) =>
  toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));

export const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes)
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");
};

export const authOrigin = (c: AuthContext) =>
  c.env.AUTH_ORIGIN ??
  c.env.APP_ORIGIN?.split(",")[0]?.trim() ??
  "http://localhost:5173";

export const rpID = (c: AuthContext) =>
  c.env.AUTH_RP_ID ?? new URL(authOrigin(c)).hostname;

export const userById = async (env: Env, id: string) =>
  env.DB.prepare("SELECT id, email, name, picture FROM users WHERE id = ?")
    .bind(id)
    .first<AuthUser>();

export const getAuthUser = async (c: AuthContext): Promise<AuthUser | null> => {
  const devUser =
    c.env.ENVIRONMENT === "development" ? c.env.DEV_USER_ID?.trim() : "";
  if (devUser) {
    const email = devUser.includes("@") ? devUser : `${devUser}@local.dev`;
    return upsertUser(c.env, email);
  }
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await hashToken(token);
  try {
    return await c.env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.picture
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
      .bind(tokenHash, Date.now())
      .first<AuthUser>();
  } catch {
    return null;
  }
};

export const setAuthSession = async (c: AuthContext, userId: string) => {
  const token = randomToken();
  const now = Date.now();
  await c.env.DB.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(
      await hashToken(token),
      userId,
      now + SESSION_DAYS * 24 * 60 * 60 * 1000,
      now,
    )
    .run();
  setCookie(c, SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: c.env.ENVIRONMENT !== "development",
    sameSite: "Lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
};

export const clearAuthSession = async (c: AuthContext) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await hashToken(token))
      .run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
};

export const getAnonymousId = async (c: AuthContext) => {
  if (!c.env.SESSION_SECRET) return null;
  const value = await getSignedCookie(c, c.env.SESSION_SECRET, "uikit_session");
  return value || null;
};

export const upsertUser = async (env: Env, email: string) => {
  const now = Date.now();
  const existing = await env.DB.prepare(
    "SELECT id, email, name, picture FROM users WHERE email = ?",
  )
    .bind(email)
    .first<AuthUser>();
  if (existing) {
    await env.DB.prepare("UPDATE users SET email_verified_at = ? WHERE id = ?")
      .bind(now, existing.id)
      .run();
    return existing;
  }
  const user = {
    id: `usr-${crypto.randomUUID()}`,
    email,
    name: null,
    picture: null,
  };
  await env.DB.prepare(
    "INSERT INTO users (id, email, email_verified_at, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(user.id, email, now, now)
    .run();
  return user;
};

export const claimAnonymousDocs = async (
  env: Env,
  anonymousId: string,
  userId: string,
) => {
  if (!anonymousId || anonymousId === userId) return;
  const owned = await env.DB.prepare("SELECT id FROM docs WHERE owner_id = ?")
    .bind(anonymousId)
    .all<{ id: string }>();
  const memberships = await env.DB.prepare(
    "SELECT doc_id, role FROM doc_members WHERE user_id = ?",
  )
    .bind(anonymousId)
    .all<{ doc_id: string; role: string }>();
  const roles = new Map(
    (memberships.results ?? []).map(row => [row.doc_id, row.role]),
  );
  const now = Date.now();
  for (const row of owned.results ?? []) roles.set(row.id, "owner");
  for (const [docId, role] of roles) {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR IGNORE INTO doc_members (doc_id, user_id, role, created_at) VALUES (?, ?, ?, ?)",
      ).bind(docId, userId, role, now),
      env.DB.prepare(
        "UPDATE docs SET owner_id = ? WHERE id = ? AND owner_id = ?",
      ).bind(userId, docId, anonymousId),
      env.DB.prepare(
        "DELETE FROM doc_members WHERE doc_id = ? AND user_id = ?",
      ).bind(docId, anonymousId),
    ]);
  }
};
