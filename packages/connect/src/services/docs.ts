import { z } from "zod";
import {
  googleJson,
  googleUrl,
  withGoogleToken,
  type IGoogleApiOptions,
} from "../http";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";

const DOCS_ORIGIN = "https://docs.googleapis.com";

type ITextRunElement = { textRun?: { content?: string } };
type IDocElement = {
  endIndex?: number;
  paragraph?: { elements?: ITextRunElement[] };
  table?: {
    tableRows?: Array<{
      tableCells?: Array<{ content?: IDocElement[] }>;
    }>;
  };
};

type IDocument = {
  documentId?: string;
  title?: string;
  revisionId?: string;
  body?: { content?: IDocElement[] };
};

const elementText = (element: IDocElement): string => {
  if (element.paragraph) {
    return (element.paragraph.elements ?? [])
      .map(item => item.textRun?.content ?? "")
      .join("");
  }
  if (element.table) {
    return (element.table.tableRows ?? [])
      .map(row =>
        (row.tableCells ?? [])
          .map(cell => (cell.content ?? []).map(elementText).join(""))
          .join("\t"),
      )
      .join("\n");
  }
  return "";
};

export const documentText = (document: IDocument) =>
  (document.body?.content ?? []).map(elementText).join("");

const documentUrl = (documentId: string) =>
  `https://docs.google.com/document/d/${encodeURIComponent(documentId)}/edit`;

export const readGoogleDoc = async (
  options: IGoogleApiOptions,
  documentId: string,
) => {
  const document = await googleJson<IDocument>(
    options,
    "GET",
    googleUrl(DOCS_ORIGIN, `/v1/documents/${encodeURIComponent(documentId)}`),
  );
  const text = documentText(document ?? {});
  return {
    documentId: document?.documentId ?? documentId,
    title: document?.title ?? "",
    revisionId: document?.revisionId ?? null,
    text,
    characterCount: text.length,
    url: documentUrl(documentId),
  };
};

const batchUpdate = async (
  options: IGoogleApiOptions,
  documentId: string,
  requests: Record<string, unknown>[],
) =>
  googleJson<{ replies?: unknown[] }>(
    options,
    "POST",
    googleUrl(
      DOCS_ORIGIN,
      `/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
    ),
    { requests },
  );

export const createGoogleDoc = async (
  options: IGoogleApiOptions,
  input: { title: string; initialText?: string },
) => {
  const document = await googleJson<IDocument>(
    options,
    "POST",
    googleUrl(DOCS_ORIGIN, "/v1/documents"),
    { title: input.title },
  );
  const documentId = document?.documentId;
  if (!documentId) throw new Error("Google Docs did not return a document id");
  if (input.initialText) {
    await batchUpdate(options, documentId, [
      {
        insertText: {
          location: { index: 1 },
          text: input.initialText,
        },
      },
    ]);
  }
  return {
    documentId,
    title: input.title,
    url: documentUrl(documentId),
    insertedText: Boolean(input.initialText),
  };
};

export const appendGoogleDocText = async (
  options: IGoogleApiOptions,
  input: { documentId: string; text: string },
) => {
  const document = await googleJson<IDocument>(
    options,
    "GET",
    googleUrl(
      DOCS_ORIGIN,
      `/v1/documents/${encodeURIComponent(input.documentId)}`,
    ),
  );
  const content = document?.body?.content ?? [];
  const endIndex = content[content.length - 1]?.endIndex ?? 1;
  const index = Math.max(1, endIndex - 1);
  await batchUpdate(options, input.documentId, [
    { insertText: { location: { index }, text: input.text } },
  ]);
  return {
    documentId: input.documentId,
    insertedAt: index,
    appendedCharacters: input.text.length,
    url: documentUrl(input.documentId),
  };
};

export const batchUpdateGoogleDoc = async (
  options: IGoogleApiOptions,
  input: { documentId: string; requests: Record<string, unknown>[] },
) => {
  const result = await batchUpdate(options, input.documentId, input.requests);
  return {
    documentId: input.documentId,
    replies: result?.replies ?? [],
    url: documentUrl(input.documentId),
  };
};

const requestList = z.array(z.record(z.string(), z.unknown())).min(1).max(100);

export const docsTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "google_docs_read",
    title: "Read Google Doc",
    description:
      "Read an app-accessible Google Doc with drive.file scope and return its plain text.",
    replay: "safe",
    service: "docs",
    inputSchema: z.object({ documentId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => readGoogleDoc(options, input.documentId)),
  }),
  defineGoogleTool({
    name: "google_docs_create",
    title: "Create Google Doc",
    description:
      "Create a Google Doc owned by this app (drive.file) with optional initial text.",
    replay: "unsafe",
    service: "docs",
    inputSchema: z.object({
      title: z.string().trim().min(1).max(300),
      initialText: z.string().max(500_000).optional(),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => createGoogleDoc(options, input)),
  }),
  defineGoogleTool({
    name: "google_docs_append_text",
    title: "Append text to Google Doc",
    description:
      "Insert text at the end of an app-accessible Google Doc. Pass a leading newline if you want a paragraph break.",
    replay: "unsafe",
    service: "docs",
    inputSchema: z.object({
      documentId: z.string().trim().min(1),
      text: z.string().min(1).max(500_000),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => appendGoogleDocText(options, input)),
  }),
  defineGoogleTool({
    name: "google_docs_batch_update",
    title: "Batch update Google Doc",
    description:
      "Send raw Google Docs API batchUpdate requests to an app-accessible Doc for advanced formatting and structural edits. Requests use the Docs API JSON schema.",
    replay: "unsafe",
    service: "docs",
    inputSchema: z.object({
      documentId: z.string().trim().min(1),
      requests: requestList,
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => batchUpdateGoogleDoc(options, input)),
  }),
];
