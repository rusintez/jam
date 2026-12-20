import type { z } from "zod";

export type IGoogleConnectService =
  | "gmail"
  | "calendar"
  | "drive"
  | "docs"
  | "sheets"
  | "slides"
  | "meet";

export type IGoogleConnectionSummary = {
  configured: boolean;
  connected: boolean;
  googleEmail: string | null;
  scopes: string[];
  needsReconnect: boolean;
  lastError: string | null;
  connectedAt: number | null;
};

export type IGoogleCalendarRecord = {
  calendarId: string;
  summary: string;
  timeZone: string | null;
  createdAt: number;
};

export type IGoogleCalendarStore = {
  list: (accountId: string) => Promise<IGoogleCalendarRecord[]>;
  remember: (accountId: string, record: IGoogleCalendarRecord) => Promise<void>;
  forget: (accountId: string, calendarId: string) => Promise<void>;
};

export type IGoogleToolContext = {
  accountId: string;
  getAccessToken: () => Promise<string>;
  calendarStore: IGoogleCalendarStore;
  describeConnection: () => Promise<IGoogleConnectionSummary>;
  fetchImpl?: typeof fetch;
};

export type IGoogleToolDefinition = {
  name: string;
  title: string;
  description: string;
  replay: "safe" | "unsafe";
  service: IGoogleConnectService;
  inputSchema: z.ZodObject<z.ZodRawShape>;
  execute: (
    ctx: IGoogleToolContext,
    input: Record<string, unknown>,
  ) => Promise<unknown>;
};

export const defineGoogleTool = <S extends z.ZodObject<z.ZodRawShape>>(tool: {
  name: string;
  title: string;
  description: string;
  replay: "safe" | "unsafe";
  service: IGoogleConnectService;
  inputSchema: S;
  execute: (ctx: IGoogleToolContext, input: z.infer<S>) => Promise<unknown>;
}): IGoogleToolDefinition => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  replay: tool.replay,
  service: tool.service,
  inputSchema: tool.inputSchema,
  execute: (ctx, raw) =>
    tool.execute(ctx, tool.inputSchema.parse(raw) as z.infer<S>),
});
