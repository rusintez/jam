import { z } from "zod";
import {
  buildDocx,
  extractDocxText,
  WORD_DOCX_MIME_TYPE,
} from "../microsoft-docx";
import {
  microsoftBytes,
  microsoftGraphUrl,
  microsoftJson,
  microsoftUpload,
  withMicrosoftToken,
  type IMicrosoftApiOptions,
} from "../microsoft-http";
import {
  defineMicrosoftTool,
  type IMicrosoftToolDefinition,
} from "../microsoft-types";
import { orDefault } from "../values";

const ITEM_SELECT =
  "id,name,size,lastModifiedDateTime,createdDateTime,webUrl,file,folder,parentReference";

const TEXT_EXTENSIONS: Record<string, true> = {
  txt: true,
  md: true,
  markdown: true,
  csv: true,
  json: true,
  html: true,
  htm: true,
  xml: true,
  log: true,
  yaml: true,
  yml: true,
  ts: true,
  tsx: true,
  js: true,
  jsx: true,
  css: true,
  py: true,
};

type IGraphDriveItem = {
  id?: string;
  name?: string;
  size?: number;
  lastModifiedDateTime?: string;
  createdDateTime?: string;
  webUrl?: string;
  file?: { mimeType?: string };
  folder?: { childCount?: number };
  parentReference?: { driveId?: string; id?: string; path?: string };
};

const driveItemView = (item: IGraphDriveItem) => ({
  id: orDefault(item.id, ""),
  name: orDefault(item.name, ""),
  size: orDefault(item.size, 0),
  lastModifiedDateTime: orDefault(item.lastModifiedDateTime, null),
  createdDateTime: orDefault(item.createdDateTime, null),
  webUrl: orDefault(item.webUrl, null),
  mimeType: orDefault(item.file?.mimeType, null),
  isFolder: Boolean(item.folder),
  childCount: orDefault(item.folder?.childCount, null),
  parentReference: item.parentReference ?? null,
});

const extensionOf = (name: string) => {
  const match = /\.([^./]+)$/.exec(name.toLowerCase());
  return match?.[1] ?? "";
};

const MIME_BY_EXTENSION: Record<string, string> = {
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  html: "text/html",
  htm: "text/html",
  xml: "application/xml",
};

const contentTypeFor = (name: string, format?: "text" | "docx") => {
  if (format === "docx" || extensionOf(name) === "docx") {
    return WORD_DOCX_MIME_TYPE;
  }
  return MIME_BY_EXTENSION[extensionOf(name)] ?? "text/plain";
};

const isTextFile = (name: string, mimeType: string) =>
  mimeType.startsWith("text/") ||
  mimeType.includes("json") ||
  mimeType.includes("xml") ||
  Boolean(TEXT_EXTENSIONS[extensionOf(name)]);

const encodedName = (name: string) => {
  const trimmed = name.trim();
  if (!trimmed || trimmed.includes("/") || trimmed.includes("\\")) {
    throw new Error(
      "File name must be a simple file name without path separators",
    );
  }
  return trimmed;
};

const encodeBytes = (
  name: string,
  content: string,
  format?: "text" | "docx",
) => {
  if (format === "docx" || extensionOf(name) === "docx") {
    return buildDocx(content);
  }
  return new TextEncoder().encode(content);
};

const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    for (const byte of chunk) binary += String.fromCharCode(byte);
  }
  return btoa(binary);
};

const decodeDriveBytes = (
  name: string,
  mimeType: string,
  bytes: Uint8Array,
) => {
  if (extensionOf(name) === "docx" || mimeType === WORD_DOCX_MIME_TYPE) {
    return { kind: "docx", text: extractDocxText(bytes) };
  }
  if (isTextFile(name, mimeType)) {
    return {
      kind: "text",
      text: new TextDecoder().decode(bytes).slice(0, 200_000),
    };
  }
  return { kind: "binary", base64: toBase64(bytes) };
};

const uploadPath = (name: string, folderId?: string) =>
  folderId
    ? `/me/drive/items/${encodeURIComponent(folderId)}:/${encodeURIComponent(name)}:/content`
    : `/me/drive/root:/${encodeURIComponent(name)}:/content`;

export const listMicrosoftDriveItems = async (
  options: IMicrosoftApiOptions,
  input: { folderId?: string; search?: string; top?: number },
) => {
  const path = input.search
    ? microsoftGraphUrl(
        `/me/drive/root/search(q='${encodeURIComponent(
          input.search.replaceAll("'", "''"),
        )}')`,
        { $select: ITEM_SELECT, $top: input.top ?? 50 },
      )
    : microsoftGraphUrl(
        input.folderId
          ? `/me/drive/items/${encodeURIComponent(input.folderId)}/children`
          : "/me/drive/root/children",
        { $select: ITEM_SELECT, $top: input.top ?? 50 },
      );
  const data = await microsoftJson<{ value?: IGraphDriveItem[] }>(
    options,
    "GET",
    path,
  );
  return { items: (data?.value ?? []).map(driveItemView) };
};

export const getMicrosoftDriveItem = async (
  options: IMicrosoftApiOptions,
  itemId: string,
) => {
  const item = await microsoftJson<IGraphDriveItem>(
    options,
    "GET",
    microsoftGraphUrl(`/me/drive/items/${encodeURIComponent(itemId)}`, {
      $select: ITEM_SELECT,
    }),
  );
  return { item: driveItemView(item ?? {}) };
};

export const readMicrosoftDriveFile = async (
  options: IMicrosoftApiOptions,
  itemId: string,
) => {
  const item = await microsoftJson<IGraphDriveItem>(
    options,
    "GET",
    microsoftGraphUrl(`/me/drive/items/${encodeURIComponent(itemId)}`, {
      $select: ITEM_SELECT,
    }),
  );
  if (!item || !item.id) throw new Error("OneDrive item not found");
  if (item.folder) throw new Error("Item is a folder, not a file");
  const name = orDefault(item.name, "file");
  if (orDefault(item.size, 0) > 5_000_000) {
    throw new Error("File is larger than the 5 MB connector read limit");
  }
  const { bytes, contentType } = await microsoftBytes(
    options,
    `/me/drive/items/${encodeURIComponent(itemId)}/content`,
  );
  const mimeType = orDefault(item.file?.mimeType, contentType);
  return {
    item: driveItemView(item),
    ...decodeDriveBytes(name, mimeType, bytes),
  };
};

export const createMicrosoftDriveFile = async (
  options: IMicrosoftApiOptions,
  input: {
    name: string;
    content: string;
    format?: "text" | "docx";
    folderId?: string;
  },
) => {
  const name = encodedName(input.name);
  const bytes = encodeBytes(name, input.content, input.format);
  const item = await microsoftUpload<IGraphDriveItem>(
    options,
    uploadPath(name, input.folderId),
    bytes,
    contentTypeFor(name, input.format),
  );
  return { item: driveItemView(item ?? {}) };
};

export const updateMicrosoftDriveFile = async (
  options: IMicrosoftApiOptions,
  itemId: string,
  input: { content: string; format?: "text" | "docx" },
) => {
  const existing = await microsoftJson<IGraphDriveItem>(
    options,
    "GET",
    microsoftGraphUrl(`/me/drive/items/${encodeURIComponent(itemId)}`, {
      $select: "id,name,file,folder",
    }),
  );
  if (!existing || !existing.id) throw new Error("OneDrive item not found");
  if (existing.folder) throw new Error("Item is a folder, not a file");
  const name = orDefault(existing.name, "file");
  const bytes = encodeBytes(name, input.content, input.format);
  const item = await microsoftUpload<IGraphDriveItem>(
    options,
    `/me/drive/items/${encodeURIComponent(itemId)}/content`,
    bytes,
    contentTypeFor(name, input.format),
  );
  return { item: driveItemView(item ?? {}) };
};

export const createMicrosoftDriveFolder = async (
  options: IMicrosoftApiOptions,
  input: { name: string; folderId?: string },
) => {
  const name = encodedName(input.name);
  const path = input.folderId
    ? `/me/drive/items/${encodeURIComponent(input.folderId)}/children`
    : "/me/drive/root/children";
  const item = await microsoftJson<IGraphDriveItem>(options, "POST", path, {
    name,
    folder: {},
    "@microsoft.graph.conflictBehavior": "rename",
  });
  return { item: driveItemView(item ?? {}) };
};

export const deleteMicrosoftDriveItem = async (
  options: IMicrosoftApiOptions,
  itemId: string,
) => {
  await microsoftJson<void>(
    options,
    "DELETE",
    `/me/drive/items/${encodeURIComponent(itemId)}`,
  );
  return { deleted: true, id: itemId };
};

const fileFormatSchema = z.enum(["text", "docx"]).default("text");

export const microsoftDriveTools: IMicrosoftToolDefinition[] = [
  defineMicrosoftTool({
    name: "microsoft_drive_list",
    title: "List OneDrive files",
    description:
      "List files and folders in the connected user's OneDrive root or a folder id, or search OneDrive by filename/content.",
    replay: "safe",
    service: "drive",
    inputSchema: z.object({
      folderId: z.string().trim().min(1).optional(),
      search: z.string().trim().min(1).max(200).optional(),
      top: z.number().int().min(1).max(100).optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        listMicrosoftDriveItems(options, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drive_get",
    title: "Get OneDrive item",
    description: "Read metadata for a OneDrive file or folder by item id.",
    replay: "safe",
    service: "drive",
    inputSchema: z.object({ itemId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        getMicrosoftDriveItem(options, input.itemId),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drive_read_file",
    title: "Read OneDrive file",
    description:
      "Read a OneDrive file by item id. Word .docx files are converted to plain text; text files are returned as UTF-8; other files are returned as base64 (max 5 MB).",
    replay: "safe",
    service: "drive",
    inputSchema: z.object({ itemId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        readMicrosoftDriveFile(options, input.itemId),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drive_create_file",
    title: "Create OneDrive file",
    description:
      "Create a text file or Word .docx document in OneDrive from plain text. Returns the new item.",
    replay: "unsafe",
    service: "drive",
    inputSchema: z.object({
      name: z.string().trim().min(1).max(255),
      content: z.string().max(2_000_000),
      format: fileFormatSchema.optional(),
      folderId: z.string().trim().min(1).optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        createMicrosoftDriveFile(options, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drive_update_file",
    title: "Update OneDrive file",
    description:
      "Overwrite the content of an existing OneDrive text or .docx file from plain text.",
    replay: "unsafe",
    service: "drive",
    inputSchema: z.object({
      itemId: z.string().trim().min(1),
      content: z.string().max(2_000_000),
      format: fileFormatSchema.optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        updateMicrosoftDriveFile(options, input.itemId, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drive_create_folder",
    title: "Create OneDrive folder",
    description:
      "Create a folder in the connected user's OneDrive root or under a folder id.",
    replay: "unsafe",
    service: "drive",
    inputSchema: z.object({
      name: z.string().trim().min(1).max(255),
      folderId: z.string().trim().min(1).optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        createMicrosoftDriveFolder(options, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_drive_delete",
    title: "Delete OneDrive item",
    description: "Delete a OneDrive file or folder by item id. Destructive.",
    replay: "unsafe",
    service: "drive",
    inputSchema: z.object({ itemId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        deleteMicrosoftDriveItem(options, input.itemId),
      ),
  }),
];
