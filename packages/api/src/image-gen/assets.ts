import type { Env } from "../env";
import { DEFAULT_DISPLAY_MAX } from "./config";
import { ImageGenError } from "./errors";
import type { IGeneratedImage, IStoredImage } from "./types";

const clampDisplay = (value: number) =>
  Math.max(1, Math.min(4_000, Math.round(value)));

export const fitDisplaySize = (
  naturalWidth: number,
  naturalHeight: number,
  width?: number,
  height?: number,
) => {
  const aspect = naturalWidth / Math.max(1, naturalHeight);
  if (width !== undefined && height !== undefined) {
    return { width: clampDisplay(width), height: clampDisplay(height) };
  }
  if (width !== undefined) {
    return { width: clampDisplay(width), height: clampDisplay(width / aspect) };
  }
  if (height !== undefined) {
    return {
      width: clampDisplay(height * aspect),
      height: clampDisplay(height),
    };
  }
  const scale = DEFAULT_DISPLAY_MAX / Math.max(naturalWidth, naturalHeight);
  return {
    width: clampDisplay(naturalWidth * scale),
    height: clampDisplay(naturalHeight * scale),
  };
};

export const storeGeneratedImage = async (
  bucket: Env["BUCKET"],
  docId: string,
  image: IGeneratedImage,
  meta: { model: string; interactionId?: string },
): Promise<IStoredImage> => {
  const assetId = crypto.randomUUID();
  const key = `docs/${docId}/${assetId}`;
  try {
    await bucket.put(key, image.bytes, {
      httpMetadata: { contentType: image.mimeType },
      customMetadata: {
        docId,
        source: "agent-image-gen",
        model: meta.model,
        ...(meta.interactionId ? { interactionId: meta.interactionId } : {}),
      },
    });
  } catch {
    throw new ImageGenError(
      "storage_failed",
      "Failed to store generated image.",
      500,
    );
  }
  return {
    ...image,
    assetId,
    key,
    url: `/api/assets/${docId}/${assetId}`,
  };
};
