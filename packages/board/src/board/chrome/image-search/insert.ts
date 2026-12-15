import { wrapIconSvg, type IconSurface } from "@uikit/protocol/icon-surface";
import type { ImageSearchResult } from "../image-search-types";
import { timeoutSignal } from "../../abort";
import type { BoardApi } from "./types";

const MAX_BYTES = 10 * 1024 * 1024;

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(blob);
  });

export const svgToPng = async (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0, 512, 512);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
};

export async function download(result: ImageSearchResult) {
  const response = await fetch(result.thumbnail, {
    signal: timeoutSignal(15_000),
  });
  if (!response.ok) throw new Error("Could not download image");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) throw new Error("Image is too large");
  const blob = await response.blob();
  if (!blob.type.startsWith("image/") || blob.size > MAX_BYTES) {
    throw new Error("Not a usable image");
  }
  return blob;
}

export async function imageFile(
  blob: Blob,
  result: ImageSearchResult,
  surface: IconSurface,
) {
  if (!result.icon || surface !== "card") return { file: blob, card: false };
  const svg = await blob.text();
  return {
    file: new Blob([wrapIconSvg(svg, "card")], { type: "image/svg+xml" }),
    card: true,
  };
}

export async function imageData(
  file: Blob,
  original: Blob,
  result: ImageSearchResult,
  card: boolean,
  uploaded: string | null,
) {
  if (uploaded?.trim()) return uploaded;
  if (card) return blobToDataUrl(file);
  return result.icon ? svgToPng(original) : blobToDataUrl(original);
}

const uploadIfNeeded = async (
  uploadImage: ((file: Blob) => Promise<string | null>) | undefined,
  file: Blob,
) => (uploadImage ? await uploadImage(file).catch(() => null) : null);

export async function insertSearchImage(
  api: BoardApi,
  result: ImageSearchResult,
  uploadImage: ((file: Blob) => Promise<string | null>) | undefined,
  surface: IconSurface,
  isAlive: () => boolean,
) {
  const blob = await download(result);
  const { file, card } = await imageFile(blob, result, surface);
  if (!isAlive()) return;
  const uploaded = await uploadIfNeeded(uploadImage, file);
  const data = await imageData(file, blob, result, card, uploaded);
  if (!isAlive()) return;
  const size = result.icon ? 96 : undefined;
  const width = size ?? result.width ?? 640;
  const height = size ?? result.height ?? 480;
  api.addImage(
    data,
    width,
    height,
    undefined,
    result.title,
    Boolean(result.icon),
  );
}
