import type { IBoardSnapshot } from "@uikit/protocol";
import type { IAgentAttachment } from "../attachments";
import type { Env } from "../env";
import { base64ToBytes, bytesToBase64 } from "./base64";
import {
  MAX_REFERENCE_BYTES,
  MAX_REFERENCE_IMAGES,
  REFERENCE_MIME_TYPES,
  type ImageMimeType,
} from "./config";
import { ImageGenError } from "./errors";
import type { IReferenceImage } from "./types";

const dataUrlPattern =
  /^data:(image\/(?:png|jpeg|webp|gif));base64,([a-z0-9+/=]+)$/i;
const assetUrlPattern = /^\/api\/assets\/([^/]+)\/([^/]+)$/;
const imgSrcPattern = /<img\b[^>]*\bsrc="([^"]+)"/i;

const referenceMimeSet: ReadonlySet<string> = new Set(REFERENCE_MIME_TYPES);

const normalizeMime = (value?: string): ImageMimeType | null => {
  const mime = (value ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return referenceMimeSet.has(mime) ? (mime as ImageMimeType) : null;
};

const invalidReference = (message: string) =>
  new ImageGenError("invalid_reference", message, 400);

const readDataReference = (id: string, src: string): IReferenceImage => {
  const match = dataUrlPattern.exec(src);
  if (!match)
    throw invalidReference(`Reference ${id} is not a supported image.`);
  const mimeType = normalizeMime(match[1]);
  if (!mimeType)
    throw invalidReference(`Reference ${id} has an unsupported image type.`);
  const bytes = base64ToBytes(match[2]);
  if (bytes.byteLength > MAX_REFERENCE_BYTES) {
    throw invalidReference(`Reference ${id} exceeds the 10MiB limit.`);
  }
  return { id, mimeType, data: match[2] };
};

const readAssetReference = async (
  env: Env,
  docId: string,
  id: string,
  src: string,
): Promise<IReferenceImage> => {
  const match = assetUrlPattern.exec(src);
  if (!match || match[1] !== docId) {
    throw invalidReference(`Reference ${id} is not stored on this board.`);
  }
  const object = await env.BUCKET.get(`docs/${docId}/${match[2]}`);
  if (!object) throw invalidReference(`Reference ${id} could not be loaded.`);
  const mimeType = normalizeMime(object.httpMetadata?.contentType);
  if (!mimeType)
    throw invalidReference(`Reference ${id} has an unsupported image type.`);
  if (object.size > MAX_REFERENCE_BYTES) {
    throw invalidReference(`Reference ${id} exceeds the 10MiB limit.`);
  }
  const bytes = new Uint8Array(await object.arrayBuffer());
  if (bytes.byteLength > MAX_REFERENCE_BYTES) {
    throw invalidReference(`Reference ${id} exceeds the 10MiB limit.`);
  }
  return { id, mimeType, data: bytesToBase64(bytes) };
};

const resolveReference = async (
  env: Env,
  docId: string,
  board: IBoardSnapshot,
  id: string,
): Promise<IReferenceImage> => {
  const object = board.doc.objects[id];
  if (!object) throw invalidReference(`Board object ${id} was not found.`);
  if (object.kind !== "image") {
    throw invalidReference(`Board object ${id} is not an image.`);
  }
  const src = imgSrcPattern.exec(object.html ?? "")?.[1];
  if (!src) throw invalidReference(`Board object ${id} has no image source.`);
  return src.startsWith("data:")
    ? readDataReference(id, src)
    : readAssetReference(env, docId, id, src);
};

const readAttachmentReference = async (
  env: Env,
  docId: string,
  id: string,
  attachments: readonly IAgentAttachment[],
): Promise<IReferenceImage> => {
  const attachment = attachments.find(item => item.id === id);
  if (!attachment) throw invalidReference(`Attachment ${id} was not found.`);
  if (!attachment.mime.startsWith("image/")) {
    throw invalidReference(`Attachment ${id} is not an image.`);
  }
  const mimeType = normalizeMime(attachment.mime);
  if (!mimeType) {
    throw invalidReference(`Attachment ${id} has an unsupported image type.`);
  }
  if (attachment.size > MAX_REFERENCE_BYTES) {
    throw invalidReference(`Attachment ${id} exceeds the 10MiB limit.`);
  }
  const object = await env.WORKSPACES.get(`agent/${docId}/${attachment.id}`);
  if (!object) throw invalidReference(`Attachment ${id} could not be loaded.`);
  if (object.size > MAX_REFERENCE_BYTES) {
    throw invalidReference(`Attachment ${id} exceeds the 10MiB limit.`);
  }
  const bytes = new Uint8Array(await object.arrayBuffer());
  if (bytes.byteLength > MAX_REFERENCE_BYTES) {
    throw invalidReference(`Attachment ${id} exceeds the 10MiB limit.`);
  }
  return { id, mimeType, data: bytesToBase64(bytes) };
};

export type IReferenceSources = {
  boardIds?: readonly string[];
  attachmentIds?: readonly string[];
  attachments?: readonly IAgentAttachment[];
};

const resolveBoardReferences = async (
  env: Env,
  docId: string,
  board: IBoardSnapshot | null,
  ids: readonly string[],
) => {
  if (!ids.length) return [];
  if (!board) throw invalidReference("Board snapshot is unavailable.");
  const references: IReferenceImage[] = [];
  for (const id of ids) {
    references.push(await resolveReference(env, docId, board, id));
  }
  return references;
};

const resolveAttachmentReferences = async (
  env: Env,
  docId: string,
  ids: readonly string[],
  attachments: readonly IAgentAttachment[],
) => {
  const references: IReferenceImage[] = [];
  for (const id of ids) {
    references.push(await readAttachmentReference(env, docId, id, attachments));
  }
  return references;
};

export const resolveReferences = async (
  env: Env,
  docId: string,
  board: IBoardSnapshot | null,
  sources: IReferenceSources = {},
): Promise<IReferenceImage[]> => {
  const boardIds = [...new Set(sources.boardIds ?? [])];
  const attachmentIds = [...new Set(sources.attachmentIds ?? [])];
  if (boardIds.length + attachmentIds.length > MAX_REFERENCE_IMAGES) {
    throw invalidReference(
      `At most ${MAX_REFERENCE_IMAGES} reference images are supported.`,
    );
  }
  const boardRefs = await resolveBoardReferences(env, docId, board, boardIds);
  const attachmentRefs = await resolveAttachmentReferences(
    env,
    docId,
    attachmentIds,
    sources.attachments ?? [],
  );
  return [...boardRefs, ...attachmentRefs];
};
