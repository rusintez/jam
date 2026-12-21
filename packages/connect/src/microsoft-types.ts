import type { z } from "zod";

export type IMicrosoftConnectService = "status" | "mail" | "calendar" | "drive";

export type IMicrosoftConnectionSummary = {
  configured: boolean;
  connected: boolean;
  microsoftEmail: string | null;
  scopes: string[];
  needsReconnect: boolean;
  lastError: string | null;
  connectedAt: number | null;
};

export type IMicrosoftToolContext = {
  accountId: string;
  getAccessToken: () => Promise<string>;
  describeConnection: () => Promise<IMicrosoftConnectionSummary>;
  fetchImpl?: typeof fetch;
};

export type IMicrosoftToolDefinition = {
  name: string;
  title: string;
  description: string;
  replay: "safe" | "unsafe";
  service: IMicrosoftConnectService;
  inputSchema: z.ZodObject<z.ZodRawShape>;
  execute: (
    ctx: IMicrosoftToolContext,
    input: Record<string, unknown>,
  ) => Promise<unknown>;
};

export const defineMicrosoftTool = <
  S extends z.ZodObject<z.ZodRawShape>,
>(tool: {
  name: string;
  title: string;
  description: string;
  replay: "safe" | "unsafe";
  service: IMicrosoftConnectService;
  inputSchema: S;
  execute: (ctx: IMicrosoftToolContext, input: z.infer<S>) => Promise<unknown>;
}): IMicrosoftToolDefinition => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  replay: tool.replay,
  service: tool.service,
  inputSchema: tool.inputSchema,
  execute: (ctx, raw) =>
    tool.execute(ctx, tool.inputSchema.parse(raw) as z.infer<S>),
});
