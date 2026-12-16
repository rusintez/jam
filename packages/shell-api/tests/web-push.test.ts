import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { b64UrlToBytes, bytesToB64Url, sendWebPush } from "../src/push/webpush";

const utf8 = (value: string) => new TextEncoder().encode(value);

const concat = (...chunks: Uint8Array[]) => {
  const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
};

const hkdf = async (
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number,
) => {
  const key = await crypto.subtle.importKey(
    "raw",
    ikm as BufferSource,
    "HKDF",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: salt as BufferSource,
      info: info as BufferSource,
    },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
};

const makeVapid = async () => {
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);
  const raw = concat(
    new Uint8Array([4]),
    b64UrlToBytes(jwk.x!),
    b64UrlToBytes(jwk.y!),
  );
  return {
    jwk,
    env: {
      VAPID_PUBLIC_KEY: bytesToB64Url(raw),
      VAPID_PRIVATE_KEY: bytesToB64Url(b64UrlToBytes(jwk.d!)),
      VAPID_SUBJECT: "mailto:test@example.com",
    } as never,
  };
};

const verifyVapid = async (authHeader: string, jwk: JsonWebKey) => {
  const match = /^vapid t=([^,]+), k=(.+)$/.exec(authHeader);
  assert.ok(match, "vapid authorization header");
  const [header, claims, signature] = match[1]!.split(".");
  const key = await crypto.subtle.importKey(
    "jwk",
    { ...jwk, d: undefined, key_ops: ["verify"] },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    b64UrlToBytes(signature!) as BufferSource,
    utf8(`${header}.${claims}`) as BufferSource,
  );
  assert.equal(ok, true, "vapid signature");
};

const decryptBody = async (
  body: Uint8Array,
  uaPrivateKey: CryptoKey,
  uaPublic: Uint8Array,
  authSecret: Uint8Array,
) => {
  const salt = body.slice(0, 16);
  const idLen = body[20]!;
  const asPublic = body.slice(21, 21 + idLen);
  const ciphertext = body.slice(21 + idLen);
  const asKey = await crypto.subtle.importKey(
    "raw",
    asPublic as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: asKey },
      uaPrivateKey,
      256,
    ),
  );
  const ikm = await hkdf(
    authSecret,
    shared,
    concat(utf8("WebPush: info\0"), uaPublic, asPublic),
    32,
  );
  const cek = await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey(
    "raw",
    cek as BufferSource,
    "AES-GCM",
    false,
    ["decrypt"],
  );
  const plain = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce as BufferSource, tagLength: 128 },
      aesKey,
      ciphertext as BufferSource,
    ),
  );
  assert.equal(plain.at(-1), 2);
  return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)));
};

const makeSubscriber = async () => {
  const ua = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  return {
    privateKey: ua.privateKey,
    publicKey: new Uint8Array(
      await crypto.subtle.exportKey("raw", ua.publicKey),
    ),
    authSecret: crypto.getRandomValues(new Uint8Array(16)),
  };
};

describe("web push encryption", () => {
  it("sends an aes128gcm payload a subscriber can decrypt with valid VAPID", async () => {
    const subscriber = await makeSubscriber();
    const vapid = await makeVapid();
    const payload = {
      title: "Shell test",
      body: "Hello push",
      url: "/?thread=t1",
    };
    const originalFetch = globalThis.fetch;
    let captured: Request | null = null;
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      captured = new Request(input, init);
      return new Response(null, { status: 201 });
    }) as typeof fetch;
    try {
      const result = await sendWebPush(
        vapid.env,
        {
          endpoint: "https://fcm.googleapis.com/fcm/send/test-endpoint",
          p256dh: bytesToB64Url(subscriber.publicKey),
          auth: bytesToB64Url(subscriber.authSecret),
        },
        payload,
      );
      assert.equal(result.ok, true);
      assert.ok(captured);
      const request = captured as unknown as Request;
      await verifyVapid(request.headers.get("authorization") ?? "", vapid.jwk);
      const decoded = await decryptBody(
        new Uint8Array(await request.arrayBuffer()),
        subscriber.privateKey,
        subscriber.publicKey,
        subscriber.authSecret,
      );
      assert.deepEqual(decoded, payload);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
