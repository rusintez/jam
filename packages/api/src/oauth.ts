import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import type { Env, Variables } from "./env";
import {
  claimAnonymousDocs,
  getAnonymousId,
  setAuthSession,
  upsertUser,
} from "./auth/session";

type AuthContext = Context<{ Bindings: Env; Variables: Variables }>;
type GoogleProfile = {
  id: string;
  email: string;
  name?: string;
  picture?: string;
};
type GoogleConfig = { clientId: string; clientSecret: string };

const STATE_COOKIE = "uikit_oauth_state";
const STATE_SECONDS = 600;

const googleConfig = (c: AuthContext): GoogleConfig | null =>
  c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET
    ? {
        clientId: c.env.GOOGLE_CLIENT_ID,
        clientSecret: c.env.GOOGLE_CLIENT_SECRET,
      }
    : null;

const appOrigin = (c: AuthContext) =>
  c.env.AUTH_ORIGIN ??
  c.env.APP_ORIGIN?.split(",")[0]?.trim() ??
  "http://localhost:5173";

const callbackUrl = (c: AuthContext) =>
  `${appOrigin(c)}/api/auth/callback/google`;

const safeNext = (value: string | null | undefined) => {
  if (!value || value.length > 512) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || /[\r\n]/.test(value)) return null;
  return value === "/docs" ? "/" : value;
};

const stateCookieOptions = (c: AuthContext) => ({
  path: "/",
  httpOnly: true,
  secure: c.env.ENVIRONMENT !== "development",
  sameSite: "Lax" as const,
  maxAge: STATE_SECONDS,
});

const start = async (c: AuthContext) => {
  c.header("cache-control", "no-store");
  const config = googleConfig(c);
  if (!config || !c.env.SESSION_SECRET) {
    return c.redirect("/login?error=oauth_unconfigured");
  }
  const state = crypto.randomUUID();
  const next = safeNext(c.req.query("next"));
  await setSignedCookie(
    c,
    STATE_COOKIE,
    JSON.stringify({ state, next }),
    c.env.SESSION_SECRET,
    stateCookieOptions(c),
  );
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", callbackUrl(c));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return c.redirect(url.toString());
};

const exchange = async (
  config: GoogleConfig,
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

const profile = async (token: string): Promise<GoogleProfile | null> => {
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

const updateProfile = async (env: Env, userId: string, data: GoogleProfile) => {
  if (!data.name && !data.picture) return;
  await env.DB.prepare(
    "UPDATE users SET name = COALESCE(?, name), picture = COALESCE(?, picture) WHERE id = ?",
  )
    .bind(data.name ?? null, data.picture ?? null, userId)
    .run();
};

const findOrCreateUser = async (env: Env, data: GoogleProfile) => {
  const linked = await env.DB.prepare(
    "SELECT user_id FROM oauth_accounts WHERE provider = 'google' AND provider_account_id = ?",
  )
    .bind(data.id)
    .first<{ user_id: string }>();
  if (linked) {
    const user = await env.DB.prepare(
      "SELECT id, email, name, picture FROM users WHERE id = ?",
    )
      .bind(linked.user_id)
      .first<{
        id: string;
        email: string;
        name: string | null;
        picture: string | null;
      }>();
    if (!user) return null;
    await updateProfile(env, user.id, data);
    return {
      ...user,
      name: data.name ?? user.name,
      picture: data.picture ?? user.picture,
    };
  }
  const existing = await env.DB.prepare(
    "SELECT id, email, name, picture FROM users WHERE email = ?",
  )
    .bind(data.email)
    .first<{
      id: string;
      email: string;
      name: string | null;
      picture: string | null;
    }>();
  const user = existing ?? (await upsertUser(env, data.email));
  await updateProfile(env, user.id, data);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO oauth_accounts (provider, provider_account_id, user_id, email, created_at) VALUES ('google', ?, ?, ?, ?)",
  )
    .bind(data.id, user.id, data.email, Date.now())
    .run();
  return {
    ...user,
    name: data.name ?? user.name,
    picture: data.picture ?? user.picture,
  };
};

const signIn = async (
  c: AuthContext,
  data: GoogleProfile,
  next: string | null,
) => {
  const user = await findOrCreateUser(c.env, data);
  if (!user) return c.redirect("/login?error=oauth_failed");
  const anonymousId = await getAnonymousId(c);
  if (anonymousId) await claimAnonymousDocs(c.env, anonymousId, user.id);
  await setAuthSession(c, user.id);
  return c.redirect(next ?? "/");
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
  config: GoogleConfig,
  code: string,
  next: string | null,
) => {
  try {
    const token = await exchange(config, code, callbackUrl(c));
    if (!token) return c.redirect("/login?error=oauth_failed");
    const data = await profile(token);
    if (!data) return c.redirect("/login?error=oauth_profile");
    return signIn(c, data, next);
  } catch {
    return c.redirect("/login?error=oauth_failed");
  }
};

const callback = async (c: AuthContext) => {
  c.header("cache-control", "no-store");
  const config = googleConfig(c);
  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!config || !code || !state) {
    return c.redirect("/login?error=oauth_failed");
  }
  const oauthState = await validState(c, state);
  if (!oauthState) {
    return c.redirect("/login?error=oauth_state");
  }
  return complete(c, config, code, oauthState.next);
};

const providers = async (c: AuthContext) =>
  c.json({ google: Boolean(googleConfig(c)) });

export const oauthRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>()
  .get("/providers", providers)
  .get("/google/start", start)
  .get("/google/callback", callback);
