import type { Env } from "../env";
import { authOrigin } from "../mcp/service/core";
import type { IThreadFileRow } from "./store";

export const FILE_URL_MARKER = "shell-file:";
export const FILE_URL_TTL_SECONDS = 7 * 24 * 60 * 60;
const FILE_URL_RENEW_MARGIN_MS = 5 * 60 * 1000;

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
  const exp = Math.floor(now / 1000) + FILE_URL_TTL_SECONDS;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(env),
    new TextEncoder().encode(signatureInput(fileId, exp)),
  );
  const sig = bytesToB64Url(new Uint8Array(signature));
  return `${authOrigin(env)}/api/public/files/${encodeURIComponent(fileId)}?exp=${exp}&sig=${sig}`;
};

export const ensureFileDownloadUrl = async (
  env: Env,
  row: IThreadFileRow,
  options: { force?: boolean; now?: number } = {},
) => {
  const now = options.now ?? Date.now();
  if (
    !options.force &&
    row.download_url &&
    row.download_url_expires_at &&
    row.download_url_expires_at - now > FILE_URL_RENEW_MARGIN_MS
  ) {
    return {
      url: row.download_url,
      expiresAt: row.download_url_expires_at,
      renewed: false,
    };
  }
  const url = await signFileReadUrl(env, row.id, now);
  const expiresAt = now + FILE_URL_TTL_SECONDS * 1000;
  await env.DB.prepare(
    "UPDATE thread_files SET download_url = ?, download_url_expires_at = ? WHERE id = ?",
  )
    .bind(url, expiresAt, row.id)
    .run();
  return { url, expiresAt, renewed: true };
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
