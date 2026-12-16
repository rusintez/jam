import type { Env } from "../env";

type Bytes = Uint8Array<ArrayBuffer>;

const utf8 = (value: string) => new TextEncoder().encode(value) as Bytes;
const asSource = (value: Uint8Array) => value as unknown as BufferSource;

export const bytesToB64Url = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/g, "");
};

export const b64UrlToBytes = (value: string): Bytes => {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/") + pad;
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
};

const concat = (...chunks: Uint8Array[]): Bytes => {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
};

const hkdf = async (
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Bytes> => {
  const key = await crypto.subtle.importKey(
    "raw",
    asSource(ikm),
    "HKDF",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: asSource(salt),
      info: asSource(info),
    },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
};

const deriveKeys = async (
  uaPublic: Bytes,
  authSecret: Bytes,
  ephemeralPublic: Bytes,
  shared: Bytes,
) => {
  const ikm = await hkdf(
    authSecret,
    shared,
    concat(utf8("WebPush: info\0"), uaPublic, ephemeralPublic),
    32,
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);
  const header = new Uint8Array(21 + 65);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = 65;
  header.set(ephemeralPublic, 21);
  return { cek, nonce, header };
};

const deriveShared = async (uaPublicB64: string, authSecretB64: string) => {
  const uaPublic = b64UrlToBytes(uaPublicB64);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) {
    throw new Error("Invalid push subscription key");
  }
  const authSecret = b64UrlToBytes(authSecretB64);
  const ephemeral = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const ephemeralPublic = new Uint8Array(
    await crypto.subtle.exportKey("raw", ephemeral.publicKey),
  );
  const uaKey = await crypto.subtle.importKey(
    "raw",
    asSource(uaPublic),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: uaKey },
      ephemeral.privateKey,
      256,
    ),
  );
  return { uaPublic, authSecret, ephemeralPublic, shared };
};

const encryptPayload = async (
  uaPublicB64: string,
  authSecretB64: string,
  plaintext: Uint8Array,
): Promise<Bytes> => {
  const { uaPublic, authSecret, ephemeralPublic, shared } = await deriveShared(
    uaPublicB64,
    authSecretB64,
  );
  const { cek, nonce, header } = await deriveKeys(
    uaPublic,
    authSecret,
    ephemeralPublic,
    shared,
  );
  const aesKey = await crypto.subtle.importKey(
    "raw",
    asSource(cek),
    "AES-GCM",
    false,
    ["encrypt"],
  );
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: asSource(nonce), tagLength: 128 },
      aesKey,
      asSource(concat(plaintext, new Uint8Array([2]))),
    ),
  );
  return concat(header, ciphertext);
};

const vapidAuthHeader = async (env: Env, endpoint: string) => {
  const publicKey = env.VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error("Push is not configured");
  const pub = b64UrlToBytes(publicKey);
  if (pub.length !== 65 || pub[0] !== 4) {
    throw new Error("Invalid VAPID public key");
  }
  const subject = env.VAPID_SUBJECT ?? "mailto:admin@breezy.zsx.app";
  const header = bytesToB64Url(
    utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })),
  );
  const claims = bytesToB64Url(
    utf8(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: subject,
      }),
    ),
  );
  const unsigned = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: bytesToB64Url(pub.slice(1, 33)),
      y: bytesToB64Url(pub.slice(33, 65)),
      d: bytesToB64Url(b64UrlToBytes(privateKey)),
      ext: false,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      asSource(utf8(unsigned)),
    ),
  );
  return `vapid t=${unsigned}.${bytesToB64Url(signature)}, k=${publicKey}`;
};

const validEndpoint = (endpoint: string) => {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      !/^(localhost|127\.|0\.|10\.|192\.168\.|\[::1\])/i.test(url.hostname)
    );
  } catch {
    return false;
  }
};

export const sendWebPush = async (
  env: Env,
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: Record<string, unknown>,
) => {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return { ok: false, status: 0, reason: "not_configured" };
  }
  if (!validEndpoint(subscription.endpoint)) {
    return { ok: false, status: 0, reason: "invalid_endpoint" };
  }
  const body = await encryptPayload(
    subscription.p256dh,
    subscription.auth,
    utf8(JSON.stringify(payload)),
  );
  const authorization = await vapidAuthHeader(env, subscription.endpoint);
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      authorization,
      ttl: "3600",
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
    },
    body: body as BodyInit,
  });
  return { ok: response.ok, status: response.status, reason: null };
};
