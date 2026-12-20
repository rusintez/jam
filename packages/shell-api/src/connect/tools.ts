import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import {
  googleTools,
  listDriveFiles,
  listGmailLabels,
  type IGoogleToolContext,
  type IGoogleToolDefinition,
} from "@uikit/connect";
import { getThreadById } from "../db/threads";
import { getWorkspaceAccess } from "../db/workspaces";
import type { Env } from "../env";
import {
  defineTool,
  resolveWorkspaceId,
  workspaceInput,
  type IShellToolDefinition,
} from "../mcp/tools-base";
import {
  ensurePrincipal,
  requireWorkspace,
  ShellServiceError,
  type IMcpActor,
} from "../mcp/service/core";
import {
  createD1GoogleCalendarStore,
  describeGoogleConnectStatus,
} from "./store";
import {
  createGoogleAccountToolContext,
  getGoogleAccessToken,
} from "./service";

const MAX_TOOL_TEXT = 24_000;
const truncate = (value: string) =>
  value.length > MAX_TOOL_TEXT ? `${value.slice(0, MAX_TOOL_TEXT)}…` : value;

const connectInputSchema = (tool: IGoogleToolDefinition) =>
  z.object({
    workspaceId: workspaceInput.shape.workspaceId,
    ...tool.inputSchema.shape,
  });

const buildShellConnectTool = (
  tool: IGoogleToolDefinition,
): IShellToolDefinition =>
  defineTool({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    replay: tool.replay,
    inputSchema: connectInputSchema(tool),
    execute: async (ctx, input) => {
      const { workspaceId, ...args } = input as Record<string, unknown>;
      const workspace = resolveWorkspaceId(
        ctx,
        typeof workspaceId === "string" ? workspaceId : undefined,
      );
      const access = await requireWorkspace(ctx.env, ctx.actor, workspace);
      ensurePrincipal(access);
      const toolCtx = createGoogleAccountToolContext(
        ctx.env,
        access.workspace.account_id,
      );
      return tool.execute(toolCtx, args);
    },
  }) as IShellToolDefinition;

export const shellConnectTools: IShellToolDefinition[] = googleTools.map(
  buildShellConnectTool,
);

export type IThreadConnectDeps = {
  env: Env;
  threadId: string;
  actorId: () => string;
  isPrincipal: () => boolean;
};

const threadToolContext = async (
  deps: IThreadConnectDeps,
): Promise<IGoogleToolContext> => {
  if (!deps.isPrincipal()) {
    throw new ShellServiceError(
      "Only the workspace principal can use Google Workspace tools",
      403,
    );
  }
  const thread = await getThreadById(deps.env.DB, deps.threadId);
  if (!thread) throw new ShellServiceError("Thread not found", 404);
  const access = await getWorkspaceAccess(
    deps.env.DB,
    deps.actorId(),
    thread.workspace_id,
  );
  if (!access || access.role !== "principal") {
    throw new ShellServiceError(
      "Only the workspace principal can use Google Workspace tools",
      403,
    );
  }
  return createGoogleAccountToolContext(deps.env, access.workspace.account_id);
};

const threadRegistration = (
  deps: IThreadConnectDeps,
  tool: IGoogleToolDefinition,
): ToolRegistration => ({
  name: tool.name,
  description: tool.description,
  parameters: z.toJSONSchema(tool.inputSchema, { io: "input" }) as object,
  replay: tool.replay,
  execute: async args => {
    try {
      const ctx = await threadToolContext(deps);
      const result = await tool.execute(ctx, args as Record<string, unknown>);
      return {
        output: [
          {
            type: "text" as const,
            text: truncate(JSON.stringify(result, null, 2)),
          },
        ],
      };
    } catch (error) {
      return {
        isError: true,
        output: [
          {
            type: "text" as const,
            text: `Error: ${error instanceof Error ? error.message : "Google tool failed"}`,
          },
        ],
      };
    }
  },
});

export const createThreadConnectToolRegistrations = (
  deps: IThreadConnectDeps,
): ToolRegistration[] =>
  googleTools.map(tool => threadRegistration(deps, tool));

type IGoogleResourceReader = (env: Env, accountId: string) => Promise<unknown>;

const resourceReaders: Record<string, IGoogleResourceReader> = {
  google: async (env, accountId) => ({
    connection: await describeGoogleConnectStatus(env, accountId),
    calendars: await createD1GoogleCalendarStore(env.DB).list(accountId),
  }),
  "google-drive": async (env, accountId) =>
    listDriveFiles(
      { accessToken: await getGoogleAccessToken(env, accountId) },
      { pageSize: 20 },
    ),
  "google-gmail": async (env, accountId) =>
    listGmailLabels({
      accessToken: await getGoogleAccessToken(env, accountId),
    }),
};

export const readGoogleConnectResource = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  leaf: string,
): Promise<unknown> => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const reader = Object.hasOwn(resourceReaders, leaf)
    ? resourceReaders[leaf]
    : undefined;
  if (!reader) throw new ShellServiceError("Unknown Google resource", 404);
  return reader(env, access.workspace.account_id);
};
