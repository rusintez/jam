const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1_400;

const isSupported = (file: File) =>
  file.type.startsWith("image/") && !file.type.includes("svg");

const keepOriginal = (file: File) =>
  file.size <= 700_000 && file.type !== "image/gif";

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result ?? "")));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file);
  });

const outputType = (file: File) =>
  file.type === "image/png" && file.size < 1_500_000
    ? "image/png"
    : "image/jpeg";

async function compress(file: File, dataUrl: string) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return dataUrl;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL(outputType(file), 0.86);
}

export async function prepareImage(file: File) {
  if (!isSupported(file) || file.size > MAX_IMAGE_BYTES) return null;
  const dataUrl = await readAsDataUrl(file);
  if (keepOriginal(file)) return dataUrl;
  try {
    return await compress(file, dataUrl);
  } catch {
    return dataUrl;
  }
}

export const escapeAttribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
