import { z } from "zod";
import { withGoogleToken } from "../http";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";
import {
  createDriveFile,
  deleteDriveFile,
  exportDriveFile,
  getDriveFile,
  listDriveFiles,
} from "./drive";

const createFileSchema = z.object({
  name: z.string().trim().min(1).max(255),
  mimeType: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      "Defaults to text/plain; use application/vnd.google-apps.folder for a folder.",
    ),
  parents: z.array(z.string().trim().min(1)).max(1).optional(),
  content: z
    .string()
    .max(500_000)
    .optional()
    .describe("UTF-8 text content for upload."),
});

export const driveTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "google_drive_list_files",
    title: "List app Drive files",
    description:
      "List Drive files available through drive.file: files this app created or the user explicitly picked. Supports raw Drive q queries, mimeType filter, and pageSize.",
    replay: "safe",
    service: "drive",
    inputSchema: z.object({
      q: z.string().trim().min(1).max(1000).optional(),
      mimeType: z.string().trim().min(1).max(200).optional(),
      pageSize: z.number().int().min(1).max(100).optional(),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => listDriveFiles(options, input)),
  }),
  defineGoogleTool({
    name: "google_drive_get_file",
    title: "Get Drive file metadata",
    description: "Read metadata for an app-accessible Drive file.",
    replay: "safe",
    service: "drive",
    inputSchema: z.object({ fileId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => getDriveFile(options, input.fileId)),
  }),
  defineGoogleTool({
    name: "google_drive_create_file",
    title: "Create Drive file",
    description:
      "Create a folder or upload a UTF-8 text file into the app-accessible Drive scope. Returns id and webViewLink.",
    replay: "unsafe",
    service: "drive",
    inputSchema: createFileSchema,
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => createDriveFile(options, input)),
  }),
  defineGoogleTool({
    name: "google_drive_export_file",
    title: "Export Google file as text",
    description:
      "Export an app-accessible Google Doc, Sheet, or Slide (or download a text file) using the Drive export endpoint. Textual exports are returned up to 120k characters.",
    replay: "safe",
    service: "drive",
    inputSchema: z.object({
      fileId: z.string().trim().min(1),
      mimeType: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Export mime type, default text/plain; e.g. text/csv or application/pdf.",
        ),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => exportDriveFile(options, input)),
  }),
  defineGoogleTool({
    name: "google_drive_delete_file",
    title: "Delete Drive file",
    description:
      "Permanently delete an app-accessible Drive file. Destructive; only app-created or picked files can be deleted.",
    replay: "unsafe",
    service: "drive",
    inputSchema: z.object({ fileId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => deleteDriveFile(options, input.fileId)),
  }),
];
