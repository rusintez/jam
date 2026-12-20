import { z } from "zod";
import { withGoogleToken } from "../http";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";
import {
  appendGoogleSheet,
  batchUpdateGoogleSheet,
  createGoogleSheet,
  readGoogleSheet,
  writeGoogleSheet,
} from "./sheets";

const cellValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const cellRows = z.array(z.array(cellValue).max(200)).min(1).max(2000);
const requestList = z.array(z.record(z.string(), z.unknown())).min(1).max(100);

const weightSchema = z
  .string()
  .trim()
  .min(1)
  .optional()
  .describe("RAW or USER_ENTERED (default USER_ENTERED).");

const writeSchema = z.object({
  spreadsheetId: z.string().trim().min(1),
  range: z.string().trim().min(1).describe("A1 notation, e.g. Sheet1!A1:B2."),
  values: cellRows.describe("Rows of cell values."),
  majorDimension: z.enum(["ROWS", "COLUMNS"]).optional(),
  valueInputOption: weightSchema,
});

export const sheetsTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "google_sheets_read",
    title: "Read Google Sheet",
    description:
      "Read spreadsheet metadata (when range is omitted) or cell values for an A1 range from an app-accessible Google Sheet (drive.file).",
    replay: "safe",
    service: "sheets",
    inputSchema: z.object({
      spreadsheetId: z.string().trim().min(1),
      range: z.string().trim().min(1).optional(),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => readGoogleSheet(options, input)),
  }),
  defineGoogleTool({
    name: "google_sheets_create",
    title: "Create Google Sheet",
    description:
      "Create a Google Sheet owned by this app (drive.file) with optional named tabs.",
    replay: "unsafe",
    service: "sheets",
    inputSchema: z.object({
      title: z.string().trim().min(1).max(300),
      sheetTitles: z
        .array(z.string().trim().min(1).max(100))
        .max(50)
        .optional(),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => createGoogleSheet(options, input)),
  }),
  defineGoogleTool({
    name: "google_sheets_write",
    title: "Write Google Sheet cells",
    description:
      "Overwrite an A1 range with a 2D array of values in an app-accessible Google Sheet.",
    replay: "unsafe",
    service: "sheets",
    inputSchema: writeSchema,
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => writeGoogleSheet(options, input)),
  }),
  defineGoogleTool({
    name: "google_sheets_append",
    title: "Append Google Sheet rows",
    description:
      "Append rows after the existing table in an app-accessible Google Sheet using values.append.",
    replay: "unsafe",
    service: "sheets",
    inputSchema: writeSchema,
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => appendGoogleSheet(options, input)),
  }),
  defineGoogleTool({
    name: "google_sheets_batch_update",
    title: "Batch update Google Sheet",
    description:
      "Send raw Google Sheets API batchUpdate requests to an app-accessible spreadsheet for formatting, tab, and structural edits.",
    replay: "unsafe",
    service: "sheets",
    inputSchema: z.object({
      spreadsheetId: z.string().trim().min(1),
      requests: requestList,
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => batchUpdateGoogleSheet(options, input)),
  }),
];
