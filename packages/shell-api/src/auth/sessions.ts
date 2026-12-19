import type { IUserSession } from "../contracts";
import { hashToken, parseCookies, SESSION_COOKIE } from "./session";

type ISessionRow = {
  id: string;
  user_agent: string | null;
  created_at: number;
  expires_at: number;
  last_seen_at: number | null;
};

const browserOf = (userAgent: string) => {
  if (/Edg\//i.test(userAgent)) return "Edge";
  if (/OPR\//i.test(userAgent)) return "Opera";
  if (/CriOS|Chrome\//i.test(userAgent)) return "Chrome";
  if (/FxiOS|Firefox\//i.test(userAgent)) return "Firefox";
  if (/Safari\//i.test(userAgent)) return "Safari";
  return "Browser";
};

const platformOf = (userAgent: string) => {
  if (/iPhone/i.test(userAgent)) return "iPhone";
  if (/iPad/i.test(userAgent)) return "iPad";
  if (/Android/i.test(userAgent)) return "Android";
  if (/Mac OS X|Macintosh/i.test(userAgent)) return "Mac";
  if (/Windows/i.test(userAgent)) return "Windows";
  if (/Linux/i.test(userAgent)) return "Linux";
  return "Unknown device";
};

export const deviceLabelFromUserAgent = (
  userAgent: string | null | undefined,
) => {
  if (!userAgent?.trim()) return "Unknown device";
  return `${platformOf(userAgent)} · ${browserOf(userAgent)}`;
};

export const sessionMetadataFromRequest = (request: Request) => {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip =
    request.headers.get("cf-connecting-ip") ??
    forwarded.split(",")[0]?.trim() ??
    null;
  return {
    userAgent: request.headers.get("user-agent"),
    ip: ip || null,
  };
};

export const currentSessionId = async (
  cookieHeader: string | null | undefined,
) => {
  const token = parseCookies(cookieHeader)[SESSION_COOKIE];
  return token ? hashToken(token) : null;
};

export const listUserSessions = async (
  db: D1Database,
  userId: string,
  currentId: string | null,
): Promise<IUserSession[]> => {
  const rows = await db
    .prepare(
      `SELECT id, user_agent, created_at, expires_at, last_seen_at
       FROM sessions
       WHERE user_id = ? AND expires_at > ?
       ORDER BY created_at DESC`,
    )
    .bind(userId, Date.now())
    .all<ISessionRow>();
  return rows.results.map(row => ({
    id: row.id,
    current: row.id === currentId,
    device: deviceLabelFromUserAgent(row.user_agent),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    lastSeenAt: row.last_seen_at,
  }));
};

export const revokeUserSession = async (
  db: D1Database,
  userId: string,
  sessionId: string,
) => {
  const result = await db
    .prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?")
    .bind(sessionId, userId)
    .run();
  return result.meta.changes > 0;
};

export const revokeOtherSessions = async (
  db: D1Database,
  userId: string,
  currentId: string,
) => {
  const result = await db
    .prepare(
      "DELETE FROM sessions WHERE user_id = ? AND id != ? AND expires_at > ?",
    )
    .bind(userId, currentId, Date.now())
    .run();
  return result.meta.changes;
};
