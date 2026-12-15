import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import type { Env } from "../env";
import {
  CHALLENGE_MINUTES,
  type AuthContext,
  type ChallengeRow,
  type PasskeyRow,
} from "./types";
import {
  authOrigin,
  getAuthUser,
  randomToken,
  rpID,
  setAuthSession,
  userById,
} from "./session";

const storeChallenge = async (
  env: Env,
  challenge: string,
  userId: string | null,
  type: ChallengeRow["type"],
) => {
  const id = randomToken();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM auth_challenges WHERE expires_at <= ?").bind(
      now,
    ),
    env.DB.prepare(
      "INSERT INTO auth_challenges (id, challenge, user_id, type, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(
      id,
      challenge,
      userId,
      type,
      now + CHALLENGE_MINUTES * 60 * 1000,
      now,
    ),
  ]);
  return id;
};

const takeChallenge = async (
  env: Env,
  id: string,
  type: ChallengeRow["type"],
) => {
  const row = await env.DB.prepare(
    "SELECT challenge, user_id, type FROM auth_challenges WHERE id = ? AND type = ? AND expires_at > ?",
  )
    .bind(id, type, Date.now())
    .first<ChallengeRow>();
  await env.DB.prepare("DELETE FROM auth_challenges WHERE id = ?")
    .bind(id)
    .run();
  return row;
};

const parseJsonBody = async <T>(c: AuthContext) =>
  (await c.req.json().catch(() => null)) as T | null;

export const passkeyOptions = async (c: AuthContext) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const passkeys = await c.env.DB.prepare(
    "SELECT credential_id, transports FROM passkeys WHERE user_id = ?",
  )
    .bind(user.id)
    .all<{ credential_id: string; transports: string | null }>();
  const options = await generateRegistrationOptions({
    rpName: "Board",
    rpID: rpID(c),
    userName: user.email,
    userDisplayName: user.email,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    excludeCredentials: (passkeys.results ?? []).map(passkey => ({
      id: passkey.credential_id,
      transports: passkey.transports
        ? (JSON.parse(passkey.transports) as string[])
        : undefined,
    })),
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
  });
  const challengeId = await storeChallenge(
    c.env,
    options.challenge,
    user.id,
    "registration",
  );
  return c.json({ options, challengeId });
};

const verifyPasskeyRegistration = async (
  c: AuthContext,
  response: RegistrationResponseJSON,
  challenge: string,
) => {
  try {
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: authOrigin(c),
      expectedRPID: rpID(c),
      requireUserVerification: true,
    });
    return verification.verified
      ? verification.registrationInfo.credential
      : null;
  } catch {
    return null;
  }
};

const storePasskey = async (
  env: Env,
  userId: string,
  credential: {
    id: string;
    publicKey: Uint8Array;
    counter: number;
    transports?: string[];
  },
) => {
  await env.DB.prepare(
    "INSERT INTO passkeys (id, user_id, credential_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      crypto.randomUUID(),
      userId,
      credential.id,
      isoBase64URL.fromBuffer(credential.publicKey as Uint8Array<ArrayBuffer>),
      credential.counter,
      JSON.stringify(credential.transports ?? []),
      Date.now(),
    )
    .run();
};

export const passkeyRegister = async (c: AuthContext) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const body = await parseJsonBody<{
    challengeId?: string;
    response?: RegistrationResponseJSON;
  }>(c);
  if (!body?.challengeId || !body.response) {
    return c.json({ error: "Invalid passkey response" }, 400);
  }
  const challenge = await takeChallenge(
    c.env,
    body.challengeId,
    "registration",
  );
  if (!challenge || challenge.user_id !== user.id) {
    return c.json({ error: "Challenge expired" }, 400);
  }
  const credential = await verifyPasskeyRegistration(
    c,
    body.response,
    challenge.challenge,
  );
  if (!credential) {
    return c.json({ error: "Passkey verification failed" }, 400);
  }
  await storePasskey(c.env, user.id, credential);
  return c.json({ ok: true });
};

export const loginOptions = async (c: AuthContext) => {
  const options = await generateAuthenticationOptions({
    rpID: rpID(c),
    userVerification: "required",
  });
  const challengeId = await storeChallenge(
    c.env,
    options.challenge,
    null,
    "authentication",
  );
  return c.json({ options, challengeId });
};
const verifyPasskeyLogin = async (
  c: AuthContext,
  response: AuthenticationResponseJSON,
  challenge: string,
  passkey: PasskeyRow,
) => {
  try {
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: authOrigin(c),
      expectedRPID: rpID(c),
      credential: {
        id: passkey.credential_id,
        publicKey: isoBase64URL.toBuffer(passkey.public_key),
        counter: passkey.counter,
        transports: passkey.transports
          ? (JSON.parse(passkey.transports) as string[])
          : undefined,
      },
      requireUserVerification: true,
    });
    return verification.verified ? verification.authenticationInfo : null;
  } catch {
    return null;
  }
};

export const loginVerify = async (c: AuthContext) => {
  const body = await parseJsonBody<{
    challengeId?: string;
    response?: AuthenticationResponseJSON;
  }>(c);
  if (!body?.challengeId || !body.response) {
    return c.json({ error: "Invalid passkey response" }, 400);
  }
  const challenge = await takeChallenge(
    c.env,
    body.challengeId,
    "authentication",
  );
  const passkey = await c.env.DB.prepare(
    "SELECT * FROM passkeys WHERE credential_id = ?",
  )
    .bind(body.response.id)
    .first<PasskeyRow>();
  if (!challenge || !passkey) {
    return c.json({ error: "Passkey not found" }, 400);
  }
  const authentication = await verifyPasskeyLogin(
    c,
    body.response,
    challenge.challenge,
    passkey,
  );
  if (!authentication) {
    return c.json({ error: "Passkey verification failed" }, 400);
  }
  await c.env.DB.prepare(
    "UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?",
  )
    .bind(authentication.newCounter, Date.now(), passkey.id)
    .run();
  const user = await userById(c.env, passkey.user_id);
  if (!user) return c.json({ error: "Account not found" }, 400);
  await setAuthSession(c, user.id);
  return c.json({ ok: true, user: { id: user.id, email: user.email } });
};

export const listPasskeys = async (c: AuthContext) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const rows = await c.env.DB.prepare(
    "SELECT id, created_at, last_used_at FROM passkeys WHERE user_id = ? ORDER BY created_at DESC",
  )
    .bind(user.id)
    .all<{ id: string; created_at: number; last_used_at: number | null }>();
  return c.json({
    passkeys: (rows.results ?? []).map(row => ({
      id: row.id,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
    })),
  });
};

export const removePasskey = async (c: AuthContext) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  await c.env.DB.prepare("DELETE FROM passkeys WHERE id = ? AND user_id = ?")
    .bind(c.req.param("id"), user.id)
    .run();
  return c.json({ ok: true });
};
