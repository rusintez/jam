export const IMAGE_GEN_MODEL = "gemini-nano-banana-3";
export const IMAGE_GEN_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

export const IMAGE_SIZES = ["1K", "2K", "4K", "8K"] as const;
export const ASPECT_RATIOS = [
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
] as const;
export const THINKING_LEVELS = ["minimal", "medium", "high"] as const;
export const IMAGE_MIME_TYPES = ["image/png", "image/jpeg"] as const;
export const REFERENCE_MIME_TYPES = [
  ...IMAGE_MIME_TYPES,
  "image/webp",
  "image/gif",
] as const;

export const DEFAULT_IMAGE_SIZE = "1K";
export const DEFAULT_ASPECT_RATIO = "1:1";
export const MAX_REFERENCE_IMAGES = 14;
export const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
export const MAX_RESPONSE_BYTES = 20 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
export const DEFAULT_DISPLAY_MAX = 512;
export const REQUEST_TIMEOUT_MS = 120_000;
export const RETRY_DELAY_MS = 500;

export type ImageSize = (typeof IMAGE_SIZES)[number];
export type AspectRatio = (typeof ASPECT_RATIOS)[number];
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
export type RequestMimeType = (typeof IMAGE_MIME_TYPES)[number];
export type ImageMimeType = (typeof REFERENCE_MIME_TYPES)[number];
