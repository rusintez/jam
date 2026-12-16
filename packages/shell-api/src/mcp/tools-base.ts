import { z } from "zod";
import type { Env } from "../env";
import type { IMcpActor } from "./service/core";

export type IShellToolContext = {
  env: Env;
  actor: IMcpActor;
  defaultWorkspaceId?: string;
};

export type IShellToolDefinition = {
  name: string;
  title: string;
  description: string;
  replay: "safe" | "unsafe";
  inputSchema: z.ZodType;
  execute: (ctx: IShellToolContext, input: unknown) => Promise<unknown>;
};

export const defineTool = <S extends z.ZodType>(tool: {
  name: string;
  title: string;
  description: string;
  replay: "safe" | "unsafe";
  inputSchema: S;
  execute: (ctx: IShellToolContext, input: z.infer<S>) => Promise<unknown>;
}): IShellToolDefinition => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  replay: tool.replay,
  inputSchema: tool.inputSchema,
  execute: (ctx, input) =>
    tool.execute(ctx, tool.inputSchema.parse(input) as z.infer<S>),
});

export const resolveWorkspaceId = (
  ctx: IShellToolContext,
  workspaceId?: string,
) => {
  const id = workspaceId?.trim() || ctx.defaultWorkspaceId;
  if (!id)
    throw new Error("workspaceId is required; call list_workspaces first");
  return id;
};

export const workspaceInput = z.object({
  workspaceId: z
    .string()
    .optional()
    .describe(
      "Workspace id from list_workspaces; defaults to current workspace",
    ),
});
