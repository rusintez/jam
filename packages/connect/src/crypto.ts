const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64Url = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
};

const fromBase64Url = (value: string) => {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLength));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
};

const aesKey = async (secret: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`uikit-connect:v1:${secret}`),
  );
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
};

export const sealSecret = async (
  secret: string,
  plaintext: string,
  additionalData?: string,
) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(secret);
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      ...(additionalData
        ? { additionalData: encoder.encode(additionalData) }
        : {}),
    },
    key,
    encoder.encode(plaintext),
  );
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(encrypted))}`;
};

export const unsealSecret = async (
  secret: string,
  sealed: string,
  additionalData?: string,
) => {
  const [ivPart, dataPart] = sealed.split(".");
  if (!ivPart || !dataPart) throw new Error("Invalid sealed secret");
  const key = await aesKey(secret);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64Url(ivPart),
      ...(additionalData
        ? { additionalData: encoder.encode(additionalData) }
        : {}),
    },
    key,
    fromBase64Url(dataPart),
  );
  return decoder.decode(decrypted);
};
