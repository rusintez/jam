import type { Env } from "../env";
import { authOrigin } from "../mcp/service/core";

export const FILE_URL_MARKER = "shell-file:";
export const FILE_URL_WINDOW_SECONDS = 60 * 60;
export const FILE_URL_MIN_VALID_SECONDS = 5 * 60;

const secretOf = (env: Env) =>
  env.SESSION_SECRET ?? "shell-file-url-dev-secret";

const hmacKey = (env: Env) =>
  crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secretOf(env)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );

const signatureInput = (fileId: string, exp: number) => `${fileId}:${exp}`;

const bytesToB64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

const b64UrlToBytes = (value: string) => {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
};

export const signFileReadUrl = async (
  env: Env,
  fileId: string,
  now = Date.now(),
) => {
  const nowSeconds = Math.floor(now / 1000);
  const bucket = Math.floor(nowSeconds / FILE_URL_WINDOW_SECONDS);
  const exp =
    (bucket + 1) * FILE_URL_WINDOW_SECONDS + FILE_URL_MIN_VALID_SECONDS;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(env),
    new TextEncoder().encode(signatureInput(fileId, exp)),
  );
  const sig = bytesToB64Url(new Uint8Array(signature));
  return `${authOrigin(env)}/api/public/files/${encodeURIComponent(fileId)}?exp=${exp}&sig=${sig}`;
};

export const verifyFileReadSignature = async (
  env: Env,
  fileId: string,
  exp: number,
  sig: string,
  now = Date.now(),
) => {
  if (!Number.isInteger(exp) || exp < Math.floor(now / 1000)) return false;
  if (!sig || sig.length > 256) return false;
  try {
    return await crypto.subtle.verify(
      "HMAC",
      await hmacKey(env),
      b64UrlToBytes(sig),
      new TextEncoder().encode(signatureInput(fileId, exp)),
    );
  } catch {
    return false;
  }
};
