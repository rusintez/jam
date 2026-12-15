import { Hono } from "hono";
import type { Env, Variables } from "../env";
import { getAuthUser, clearAuthSession } from "./session";
import type { AuthContext } from "./types";
import {
  listPasskeys,
  loginOptions,
  loginVerify,
  passkeyOptions,
  passkeyRegister,
  removePasskey,
} from "./passkeys";

export const sessionInfo = async (c: AuthContext) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ user: null, hasPasskey: false });
  const count = await c.env.DB.prepare(
    "SELECT COUNT(*) AS count FROM passkeys WHERE user_id = ?",
  )
    .bind(user.id)
    .first<{ count: number }>();
  return c.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      picture: user.picture,
    },
    hasPasskey: (count?.count ?? 0) > 0,
  });
};

export const logout = async (c: AuthContext) => {
  await clearAuthSession(c);
  return c.json({ ok: true });
};

export const authRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>()
  .get("/session", sessionInfo)
  .get("/passkeys", listPasskeys)
  .delete("/passkeys/:id", removePasskey)
  .post("/logout", logout)
  .post("/passkey/register/options", passkeyOptions)
  .post("/passkey/register/verify", passkeyRegister)
  .post("/passkey/login/options", loginOptions)
  .post("/passkey/login/verify", loginVerify);
