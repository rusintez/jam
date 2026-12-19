import type { Env } from "../env";
import { ensureFileDownloadUrl, FILE_URL_MARKER } from "../files/public-url";
import { getThreadFile } from "../files/store";

const MARKER_SEGMENT = `;base64,${FILE_URL_MARKER}`;
const FILE_ID = /^[a-zA-Z0-9_-]+$/;

const markerFileId = (url: string) => {
  const index = url.indexOf(MARKER_SEGMENT);
  if (index === -1) return null;
  const fileId = url.slice(index + MARKER_SEGMENT.length);
  return FILE_ID.test(fileId) ? fileId : null;
};

const collectFileIds = (value: unknown, ids: Set<string>) => {
  if (Array.isArray(value)) {
    for (const item of value) collectFileIds(item, ids);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const entry of Object.values(value)) {
    if (typeof entry === "string") {
      const fileId = markerFileId(entry);
      if (fileId) ids.add(fileId);
    } else {
      collectFileIds(entry, ids);
    }
  }
};

const signedUrlsFor = async (
  env: Env,
  threadId: string,
  fileIds: ReadonlySet<string>,
  now: number,
) => {
  const urls = new Map<string, string>();
  await Promise.all(
    [...fileIds].map(async fileId => {
      const row = await getThreadFile(env, fileId).catch(() => null);
      if (!row || row.thread_id !== threadId) return;
      const { url } = await ensureFileDownloadUrl(env, row, { now });
      urls.set(fileId, url);
    }),
  );
  return urls;
};

const rewriteImageBlock = (
  record: Record<string, unknown>,
  urls: ReadonlyMap<string, string>,
) => {
  const image = record.image_url;
  if (!image || typeof image !== "object") return null;
  const imageRecord = image as Record<string, unknown>;
  const url = imageRecord.url;
  if (typeof url !== "string") return null;
  const fileId = markerFileId(url);
  if (!fileId) return null;
  const signed = urls.get(fileId);
  return signed
    ? { ...record, image_url: { ...imageRecord, url: signed } }
    : { type: "text", text: "[Image unavailable]" };
};

const rewriteValue = (
  value: unknown,
  urls: ReadonlyMap<string, string>,
): unknown => {
  if (Array.isArray(value)) {
    return value.map(item => rewriteValue(item, urls));
  }
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  const imageBlock = rewriteImageBlock(record, urls);
  if (imageBlock) return imageBlock;
  const next: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(record)) {
    next[key] = rewriteValue(entry, urls);
  }
  return next;
};

export const rewriteProviderPayload = async (
  env: Env,
  threadId: string,
  payload: unknown,
  now = Date.now(),
) => {
  const fileIds = new Set<string>();
  collectFileIds(payload, fileIds);
  if (fileIds.size === 0) return payload;
  const urls = await signedUrlsFor(env, threadId, fileIds, now);
  return rewriteValue(payload, urls);
};
