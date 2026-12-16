import { ensureUserProvisioned } from "../accounts/provision";
import type { IUserRow } from "../db/rows";
import type { Env } from "../env";

export type IGoogleProfile = {
  id: string;
  email: string;
  name?: string;
  picture?: string;
};

const findByGoogleId = (env: Env, id: string) =>
  env.DB.prepare(
    `SELECT u.* FROM oauth_accounts o JOIN users u ON u.id = o.user_id
     WHERE o.provider = 'google' AND o.provider_account_id = ?`,
  )
    .bind(id)
    .first<IUserRow>();

const findByEmail = (env: Env, email: string) =>
  env.DB.prepare("SELECT * FROM users WHERE email = ?")
    .bind(email)
    .first<IUserRow>();

const createUser = async (
  env: Env,
  profile: IGoogleProfile,
): Promise<IUserRow> => {
  const id = `u-${crypto.randomUUID()}`;
  const name = profile.name ?? profile.email;
  await env.DB.prepare(
    "INSERT INTO users (id, email, name, picture, created_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(id, profile.email, name, profile.picture ?? null, Date.now())
    .run();
  return { id, email: profile.email, name, picture: profile.picture ?? null };
};

const updateUser = async (
  env: Env,
  user: IUserRow,
  profile: IGoogleProfile,
): Promise<IUserRow> => {
  if (profile.name === undefined && profile.picture === undefined) return user;
  const name = profile.name ?? user.name;
  const picture = profile.picture ?? user.picture;
  await env.DB.prepare("UPDATE users SET name = ?, picture = ? WHERE id = ?")
    .bind(name, picture, user.id)
    .run();
  return { ...user, name, picture };
};

export const findOrCreateGoogleUser = async (
  env: Env,
  profile: IGoogleProfile,
): Promise<IUserRow> => {
  const existing =
    (await findByGoogleId(env, profile.id)) ??
    (await findByEmail(env, profile.email));
  const user = existing
    ? await updateUser(env, existing, profile)
    : await createUser(env, profile);
  await env.DB.prepare(
    `INSERT OR IGNORE INTO oauth_accounts
      (provider, provider_account_id, user_id, email, created_at)
     VALUES ('google', ?, ?, ?, ?)`,
  )
    .bind(profile.id, user.id, profile.email, Date.now())
    .run();
  await ensureUserProvisioned(env, user);
  return user;
};
