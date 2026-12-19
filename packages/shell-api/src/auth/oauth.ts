import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { findOrCreateGoogleUser, type IGoogleProfile } from "./google";
import { createSessionForUser } from "./middleware";
import { sessionMetadataFromRequest } from "./sessions";
import {
  clearSessionCookie,
  hashToken,
  parseCookies,
  SESSION_COOKIE,
  sessionCookie,
} from "./session";
import type { AppEnv, Env } from "../env";
import { ensureUserProvisioned } from "../accounts/provision";
import { getUserByEmail } from "../db/workspaces";
import type { IUserRow } from "../db/rows";
import { zAuthProviders } from "../contracts";

const STATE_COOKIE = "shell_oauth_state";
const STATE_SECONDS = 600;
type AuthContext = Context<AppEnv>;

const isProd = (env: Env) => env.ENVIRONMENT === "production";
const originOf = (env: Env) =>
  (
    env.AUTH_ORIGIN ??
    env.SHELL_APP_ORIGIN?.split(",")[0]?.trim() ??
    "http://localhost:5175"
  ).replace(/\/+$/, "");

const googleConfig = (env: Env) =>
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
    : null;

export const safeNext = (value: string | null | undefined) => {
  if (!value || value.length > 512) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || /[\r\n]/.test(value)) return null;
  return value;
};

const callbackUrl = (env: Env) => `${originOf(env)}/api/auth/callback/google`;

const start = async (c: AuthContext) => {
  c.header("cache-control", "no-store");
  const config = googleConfig(c.env);
  if (!config || !c.env.SESSION_SECRET) {
    return c.redirect("/?auth_error=oauth_unconfigured");
  }
  const state = crypto.randomUUID();
  const next = safeNext(c.req.query("next"));
  await setSignedCookie(
    c,
    STATE_COOKIE,
    JSON.stringify({ state, next }),
    c.env.SESSION_SECRET,
    {
      path: "/",
      httpOnly: true,
      secure: isProd(c.env),
      sameSite: "Lax",
      maxAge: STATE_SECONDS,
    },
  );
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", callbackUrl(c.env));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return c.redirect(url.toString());
};

const exchange = async (
  config: { clientId: string; clientSecret: string },
  code: string,
  redirectUri: string,
) => {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { access_token?: string };
  return data.access_token ?? null;
};

const profile = async (token: string): Promise<IGoogleProfile | null> => {
  const response = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) return null;
  const data = (await response.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  if (!data.sub || !data.email || data.email_verified !== true) return null;
  return {
    id: data.sub,
    email: data.email.toLowerCase(),
    name: data.name,
    picture: data.picture,
  };
};

const rememberSession = async (c: AuthContext, userId: string) => {
  const token = await createSessionForUser(
    c.env.DB,
    userId,
    sessionMetadataFromRequest(c.req.raw),
  );
  c.header("Set-Cookie", sessionCookie(token, undefined, isProd(c.env)));
};

const redirectError = (c: AuthContext, code: string, next: string | null) => {
  const target = next && next.startsWith("/") ? next : "/";
  const separator = target.includes("?") ? "&" : "?";
  return c.redirect(`${target}${separator}auth_error=${code}`);
};

const signIn = async (
  c: AuthContext,
  data: IGoogleProfile,
  next: string | null,
) => {
  const user = await findOrCreateGoogleUser(c.env, data);
  if (!user) return redirectError(c, "oauth_failed", next);
  await rememberSession(c, user.id);
  return c.redirect(safeNext(next) ?? "/");
};

const validState = async (c: AuthContext, state: string) => {
  if (!c.env.SESSION_SECRET) return null;
  const expected = await getSignedCookie(c, c.env.SESSION_SECRET, STATE_COOKIE);
  deleteCookie(c, STATE_COOKIE, { path: "/" });
  if (!expected) return null;
  try {
    const parsed = JSON.parse(expected) as {
      state?: string;
      next?: string | null;
    };
    if (parsed.state !== state) return null;
    return { next: safeNext(parsed.next) };
  } catch {
    return null;
  }
};

const complete = async (
  c: AuthContext,
  config: { clientId: string; clientSecret: string },
  code: string,
  next: string | null,
) => {
  try {
    const token = await exchange(config, code, callbackUrl(c.env));
    if (!token) return redirectError(c, "oauth_failed", next);
    const data = await profile(token);
    if (!data) return redirectError(c, "oauth_profile", next);
    return signIn(c, data, next);
  } catch {
    return redirectError(c, "oauth_failed", next);
  }
};

const callback = async (c: AuthContext) => {
  c.header("cache-control", "no-store");
  const config = googleConfig(c.env);
  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!config || !code || !state) {
    return redirectError(c, "oauth_failed", null);
  }
  const oauthState = await validState(c, state);
  if (!oauthState) return redirectError(c, "oauth_state", null);
  return complete(c, config, code, oauthState.next);
};

const logout = async (c: AuthContext) => {
  const token = parseCookies(c.req.header("cookie"))[SESSION_COOKIE];
  if (token) {
    await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?")
      .bind(await hashToken(token))
      .run();
  }
  c.header("Set-Cookie", clearSessionCookie(isProd(c.env)));
  return c.json({ ok: true });
};

const providers = (c: AuthContext) =>
  c.json(
    zAuthProviders.parse({
      google: Boolean(googleConfig(c.env)),
      dev: !isProd(c.env),
    }),
  );

const devUserInput = async (c: AuthContext) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
  };
  const email = (body.email ?? "dev@breezy.local").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const fallbackName = email.split("@")[0] ?? "Dev User";
  return { email, name: body.name?.trim() || fallbackName };
};

const findOrCreateDevUser = async (
  env: Env,
  input: { email: string; name: string },
): Promise<IUserRow> => {
  let user = await getUserByEmail(env.DB, input.email);
  if (!user) {
    const id = `u-${crypto.randomUUID()}`;
    await env.DB.prepare(
      "INSERT INTO users (id, email, name, picture, created_at) VALUES (?, ?, ?, NULL, ?)",
    )
      .bind(id, input.email, input.name, Date.now())
      .run();
    user = { id, email: input.email, name: input.name, picture: null };
  }
  await ensureUserProvisioned(env, user);
  return user;
};

const devLogin = async (c: AuthContext) => {
  if (isProd(c.env)) return c.json({ error: "Not found" }, 404);
  const input = await devUserInput(c);
  if (!input) return c.json({ error: "Invalid dev email" }, 400);
  const user = await findOrCreateDevUser(c.env, input);
  const token = await createSessionForUser(
    c.env.DB,
    user.id,
    sessionMetadataFromRequest(c.req.raw),
  );
  c.header("Set-Cookie", sessionCookie(token, undefined, false));
  return c.json({ ok: true });
};

export const oauthRoutes = new Hono<AppEnv>()
  .get("/providers", providers)
  .post("/dev-login", devLogin)
  .get("/google/start", start)
  .get("/callback/google", callback)
  .post("/logout", logout);
