import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getSignedCookie, setSignedCookie } from "hono/cookie";
import { getAuthUser } from "./auth/session";
import type { AppEnv, Env } from "./env";

export type Role = "owner" | "editor" | "viewer";
export type ShareRole = "editor" | "viewer" | "private";
export const roleFor = async (
  env: Env,
  docId: string,
  user: string,
): Promise<Role | null> => {
  const member = await env.DB.prepare(
    "SELECT m.role FROM doc_members m JOIN docs d ON d.id = m.doc_id WHERE m.doc_id = ? AND m.user_id = ? AND d.deleted_at IS NULL",
  )
    .bind(docId, user)
    .first<{ role: Role }>();
  if (member) return member.role;

  const shared = await env.DB.prepare(
    "SELECT share_role FROM docs WHERE id = ? AND deleted_at IS NULL",
  )
    .bind(docId)
    .first<{ share_role: ShareRole }>();
  if (shared?.share_role === "editor") return "editor";
  if (shared?.share_role === "viewer") return "viewer";
  return null;
};

export const requireRole = async (
  c: { env: Env; get: (key: "user") => string },
  docId: string,
  roles: Role[],
) => {
  const role = await roleFor(c.env, docId, c.get("user"));
  if (!role || !roles.includes(role)) {
    throw new HTTPException(403, { message: "Forbidden" });
  }
  return role;
};

export const resolveAnonymous = async (
  c: Context<AppEnv>,
): Promise<string | undefined> => {
  const devUser =
    c.env.ENVIRONMENT === "development" ? c.env.DEV_USER_ID : undefined;
  const accessUser =
    c.env.AUTH_MODE === "access"
      ? c.req.header("Cf-Access-Authenticated-User-Email")
      : undefined;
  let user = devUser ?? accessUser;
  if (!user && c.env.SESSION_SECRET) {
    const session = await getSignedCookie(
      c,
      c.env.SESSION_SECRET,
      "uikit_session",
    );
    if (session) user = session;
    if (!user) {
      user = `anon-${crypto.randomUUID()}`;
      await setSignedCookie(c, "uikit_session", user, c.env.SESSION_SECRET, {
        path: "/",
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
  }
  return user;
};

export const resolveUser = async (
  c: Context<AppEnv>,
): Promise<string | undefined> => {
  const account = await getAuthUser(c);
  return account ? account.id : resolveAnonymous(c);
};

export const recordVisit = async (c: Context<AppEnv>, docId: string) => {
  const account = await getAuthUser(c);
  if (!account) return;
  await c.env.DB.prepare(
    `INSERT INTO doc_visits (user_id, doc_id, opened_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, doc_id) DO UPDATE SET opened_at = excluded.opened_at`,
  )
    .bind(account.id, docId, Date.now())
    .run();
};
