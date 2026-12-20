import {
  googleFetch,
  googleJson,
  googleUrl,
  type IGoogleApiOptions,
} from "../http";
import { orDefault } from "../values";

const DRIVE_ORIGIN = "https://www.googleapis.com";
const DRIVE_FIELDS =
  "id,name,mimeType,size,modifiedTime,createdTime,webViewLink,parents,trashed,description";
const FOLDER_MIME = "application/vnd.google-apps.folder";
export const MAX_TEXT_EXPORT = 120_000;

type IDriveFile = {
  id?: string;
  name?: string;
  mimeType?: string;
  size?: string;
  modifiedTime?: string;
  createdTime?: string;
  webViewLink?: string;
  parents?: string[];
  trashed?: boolean;
  description?: string;
};

const fileView = (file: IDriveFile) => ({
  id: orDefault(file.id, ""),
  name: orDefault(file.name, ""),
  mimeType: orDefault(file.mimeType, ""),
  size: orDefault(file.size, null),
  modifiedTime: orDefault(file.modifiedTime, null),
  createdTime: orDefault(file.createdTime, null),
  webViewLink: orDefault(file.webViewLink, null),
  parents: orDefault(file.parents, []),
  trashed: Boolean(file.trashed),
  description: orDefault(file.description, null),
});

const filesUrl = (
  suffix = "",
  query: Record<string, string | number | boolean | undefined> = {},
) => googleUrl(DRIVE_ORIGIN, `/drive/v3/files${suffix}`, query);

const driveQuery = (input: { q?: string; mimeType?: string }) => {
  const clauses: string[] = [];
  const rawQuery = input.q?.trim();
  if (rawQuery) clauses.push(rawQuery);
  const mimeType = input.mimeType?.trim();
  if (mimeType) {
    clauses.push(
      mimeType.includes("=") || mimeType.includes("contains")
        ? mimeType
        : `mimeType = '${mimeType}'`,
    );
  }
  return clauses.length > 0 ? clauses.join(" and ") : undefined;
};

export const listDriveFiles = async (
  options: IGoogleApiOptions,
  input: { q?: string; mimeType?: string; pageSize?: number },
) => {
  const data = await googleJson<{
    files?: IDriveFile[];
    nextPageToken?: string;
  }>(
    options,
    "GET",
    filesUrl("", {
      q: driveQuery(input),
      pageSize: orDefault(input.pageSize, 50),
      fields: `files(${DRIVE_FIELDS}),nextPageToken`,
      includeItemsFromAllDrives: true,
      supportsAllDrives: true,
    }),
  );
  return {
    files: orDefault(data?.files, []).map(fileView),
    nextPageToken: orDefault(data?.nextPageToken, null),
    scopeNote:
      "drive.file exposes only files this app created or the user explicitly picked for it.",
  };
};

export const getDriveFile = async (
  options: IGoogleApiOptions,
  fileId: string,
) => {
  const file = await googleJson<IDriveFile>(
    options,
    "GET",
    filesUrl(`/${encodeURIComponent(fileId)}`, { fields: DRIVE_FIELDS }),
  );
  return { file: fileView(file ?? {}) };
};

const uploadTextFile = async (
  options: IGoogleApiOptions,
  input: {
    name: string;
    mimeType: string;
    parents?: string[];
    content: string;
  },
) => {
  const boundary = `uikit_${crypto.randomUUID()}`;
  const metadata = JSON.stringify({
    name: input.name,
    mimeType: input.mimeType,
    ...(input.parents?.length ? { parents: input.parents } : {}),
  });
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    metadata,
    `--${boundary}`,
    `Content-Type: ${input.mimeType}`,
    "",
    input.content,
    `--${boundary}--`,
  ].join("\r\n");
  const response = await googleFetch(options, {
    url: googleUrl(DRIVE_ORIGIN, "/upload/drive/v3/files", {
      uploadType: "multipart",
      fields: DRIVE_FIELDS,
    }),
    init: {
      method: "POST",
      headers: { "content-type": `multipart/related; boundary=${boundary}` },
      body,
    },
  });
  return (await response.json()) as IDriveFile;
};

const createFolder = async (
  options: IGoogleApiOptions,
  input: {
    name: string;
    mimeType: string;
    parents?: string[];
  },
) => {
  const body: Record<string, unknown> = {
    name: input.name,
    mimeType: input.mimeType,
  };
  if (input.parents?.length) body.parents = input.parents;
  return googleJson<IDriveFile>(
    options,
    "POST",
    filesUrl("", { fields: DRIVE_FIELDS }),
    body,
  );
};

export const createDriveFile = async (
  options: IGoogleApiOptions,
  input: {
    name: string;
    mimeType?: string;
    parents?: string[];
    content?: string;
  },
) => {
  const mimeType = orDefault(input.mimeType, "text/plain");
  const content = input.content;
  if (!content && mimeType !== FOLDER_MIME) {
    throw new Error("Provide content, or use the folder mime type");
  }
  const file =
    content && mimeType !== FOLDER_MIME
      ? await uploadTextFile(options, {
          name: input.name,
          mimeType,
          parents: input.parents,
          content,
        })
      : await createFolder(options, {
          name: input.name,
          mimeType,
          parents: input.parents,
        });
  return { file: fileView(orDefault(file, {})) };
};

const isTextual = (contentType: string) =>
  contentType.startsWith("text/") ||
  contentType.includes("json") ||
  contentType.includes("xml") ||
  contentType.includes("csv");

export const exportDriveFile = async (
  options: IGoogleApiOptions,
  input: { fileId: string; mimeType?: string },
) => {
  const mimeType = input.mimeType ?? "text/plain";
  const response = await googleFetch(options, {
    url: filesUrl(`/${encodeURIComponent(input.fileId)}/export`, { mimeType }),
    init: { method: "GET" },
  });
  const contentType =
    response.headers.get("content-type") ?? "application/octet-stream";
  if (!isTextual(contentType)) {
    const buffer = await response.arrayBuffer();
    return {
      fileId: input.fileId,
      mimeType,
      contentType,
      bytes: buffer.byteLength,
      content: null,
      note: "Binary export is not returned as text; export as text/csv/xml/json instead.",
    };
  }
  const text = await response.text();
  return {
    fileId: input.fileId,
    mimeType,
    contentType,
    bytes: new TextEncoder().encode(text).byteLength,
    content:
      text.length > MAX_TEXT_EXPORT ? text.slice(0, MAX_TEXT_EXPORT) : text,
    truncated: text.length > MAX_TEXT_EXPORT,
  };
};

export const deleteDriveFile = async (
  options: IGoogleApiOptions,
  fileId: string,
) => {
  await googleJson<void>(
    options,
    "DELETE",
    filesUrl(`/${encodeURIComponent(fileId)}`),
  );
  return { deleted: true, fileId };
};
