import type { Env } from "../env";
import { desktopOrigin, desktopSessionTtlSeconds } from "./desktop-config";

export type IDesktopSession = {
  userId: string;
  workspaceId: string;
  sandboxId: string;
  exp: number;
};

const b64url = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/g, "");
};

const fromB64url = (value: string) => {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/") + pad;
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
};

const secretOf = (env: Env) => env.SESSION_SECRET ?? "shell-desktop-dev-secret";

const hmac = async (env: Env, input: string) => {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secretOf(env)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(input)),
  );
};

export const signDesktopSession = async (
  env: Env,
  session: Omit<IDesktopSession, "exp">,
) => {
  const payload: IDesktopSession = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + desktopSessionTtlSeconds,
  };
  const encoded = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = b64url(await hmac(env, encoded));
  return `${encoded}.${signature}`;
};

const parseSessionPayload = (encoded: string): IDesktopSession | null => {
  try {
    const payload = JSON.parse(
      new TextDecoder().decode(fromB64url(encoded)),
    ) as IDesktopSession;
    if (!payload.userId || !payload.workspaceId || !payload.sandboxId) {
      return null;
    }
    return payload.exp * 1000 > Date.now() ? payload : null;
  } catch {
    return null;
  }
};

export const verifyDesktopSession = async (
  env: Env,
  token: string | undefined,
) => {
  const [encoded, signature] = token?.split(".") ?? [];
  if (!encoded || !signature) return null;
  const expected = b64url(await hmac(env, encoded));
  if (expected !== signature) return null;
  return parseSessionPayload(encoded);
};

export const isDesktopOriginRequest = (request: Request, env: Env) => {
  try {
    const host = (
      request.headers.get("host") ?? new URL(request.url).host
    ).toLowerCase();
    return host === new URL(desktopOrigin(env)).host.toLowerCase();
  } catch {
    return false;
  }
};
