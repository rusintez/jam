import { base64ToBytes } from "./base64";
import { MAX_IMAGE_BYTES } from "./config";
import { ImageGenError } from "./errors";
import type { IGeneratedImage, IInteractionResponse } from "./types";

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const asArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

const pngDimensions = (bytes: Uint8Array) => {
  if (bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!signature.every((value, index) => bytes[index] === value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
};

const isJpegSof = (marker: number) =>
  marker >= 0xc0 &&
  marker <= 0xcf &&
  marker !== 0xc4 &&
  marker !== 0xc8 &&
  marker !== 0xcc;

type IJpegSegment = {
  end: number;
  dimensions?: { width: number; height: number };
};

const segmentDimensions = (bytes: Uint8Array, offset: number, marker: number) =>
  isJpegSof(marker)
    ? {
        height: (bytes[offset + 3] << 8) | bytes[offset + 4],
        width: (bytes[offset + 5] << 8) | bytes[offset + 6],
      }
    : undefined;

const findJpegMarker = (bytes: Uint8Array, start: number) => {
  if (start >= bytes.length || bytes[start] !== 0xff) return null;
  let offset = start + 1;
  while (bytes[offset] === 0xff) offset += 1;
  if (offset >= bytes.length) return null;
  return { marker: bytes[offset], offset: offset + 1 };
};

const readJpegSegment = (
  bytes: Uint8Array,
  start: number,
): IJpegSegment | null => {
  const found = findJpegMarker(bytes, start);
  if (!found) return null;
  const { marker, offset } = found;
  if (marker === 0xd8 || marker === 0xd9) return { end: offset };
  if (marker === 0xda) return { end: bytes.length };
  const length = (bytes[offset] << 8) | bytes[offset + 1];
  if (length < 2) return null;
  const end = offset + length;
  if (end > bytes.length) return null;
  const dimensions = segmentDimensions(bytes, offset, marker);
  return dimensions ? { end, dimensions } : { end };
};

const isJpegStart = (bytes: Uint8Array) =>
  bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;

const jpegDimensions = (bytes: Uint8Array) => {
  if (!isJpegStart(bytes)) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    const segment = readJpegSegment(bytes, offset);
    if (!segment) return null;
    if (segment.dimensions) return segment.dimensions;
    const next = segment.end;
    if (next <= offset || next >= bytes.length) return null;
    offset = next;
  }
  return null;
};

export const imageDimensions = (bytes: Uint8Array) =>
  pngDimensions(bytes) ?? jpegDimensions(bytes);

const generatedMime = (block: Record<string, unknown>) => {
  const mime = String(
    block.mime_type ?? block.mimeType ?? "image/png",
  ).toLowerCase();
  if (!/^image\/(png|jpeg|webp|gif)$/.test(mime)) {
    throw new ImageGenError(
      "invalid_image",
      `Unsupported generated image type: ${mime}`,
      502,
    );
  }
  return mime;
};

const decodeImageData = (block: Record<string, unknown>) => {
  const data = typeof block.data === "string" ? block.data : "";
  if (!data) {
    throw new ImageGenError(
      "invalid_image",
      "Generated image has no data.",
      502,
    );
  }
  if (Math.floor((data.length * 3) / 4) > MAX_IMAGE_BYTES) {
    throw new ImageGenError(
      "image_too_large",
      "Generated image is too large to store inline. Use a smaller size or JPEG.",
      413,
    );
  }
  const bytes = base64ToBytes(data);
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new ImageGenError(
      "image_too_large",
      "Generated image is too large to store inline. Use a smaller size or JPEG.",
      413,
    );
  }
  return bytes;
};

const decodeImageBlock = (block: Record<string, unknown>): IGeneratedImage => {
  const mimeType = generatedMime(block);
  const bytes = decodeImageData(block);
  const dimensions = imageDimensions(bytes);
  if (!dimensions) {
    throw new ImageGenError(
      "invalid_image",
      "Could not read generated image dimensions.",
      502,
    );
  }
  return {
    bytes,
    mimeType: mimeType as IGeneratedImage["mimeType"],
    width: dimensions.width,
    height: dimensions.height,
  };
};

const parseBlocks = (blocks: unknown[]) => {
  const images: IGeneratedImage[] = [];
  const texts: string[] = [];
  for (const raw of blocks) {
    const block = asRecord(raw);
    if (block.type === "image") images.push(decodeImageBlock(block));
    if (block.type === "text" && typeof block.text === "string") {
      texts.push(block.text);
    }
  }
  return { images, text: texts.join("\n").trim() };
};

const parseSteps = (steps: unknown[]) => {
  const outputs = steps
    .map(asRecord)
    .filter(step => step.type === "model_output")
    .flatMap(step => asArray(step.content));
  return parseBlocks(outputs);
};

const throwRecordError = (value: unknown) => {
  const error = asRecord(value);
  const message = String(error.message ?? "Provider rejected the request.");
  throw new ImageGenError("provider_error", message.slice(0, 400), 502);
};

const noImageError = (status: string, text: string) => {
  const detail = text ? `: ${text.slice(0, 200)}` : ".";
  return new ImageGenError(
    status === "failed" || status === "cancelled"
      ? "provider_error"
      : "no_image",
    `The model did not return an image${detail}`,
    502,
  );
};

export const parseInteractionResponse = (
  json: unknown,
): IInteractionResponse => {
  const record = asRecord(json);
  if (record.error) throwRecordError(record.error);
  const parsed = parseSteps(asArray(record.steps));
  if (!parsed.images.length) {
    throw noImageError(String(record.status ?? ""), parsed.text);
  }
  const interactionId = typeof record.id === "string" ? record.id : undefined;
  return { images: parsed.images, text: parsed.text, interactionId };
};
