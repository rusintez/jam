import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import {
  googleTools,
  listDriveFiles,
  listGmailLabels,
  listMicrosoftCalendars,
  listMicrosoftDriveItems,
  listMicrosoftMessages,
  microsoftTools,
  type IGoogleToolDefinition,
  type IMicrosoftToolDefinition,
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
import {
  createMicrosoftAccountToolContext,
  getMicrosoftAccessToken,
} from "./microsoft-service";
import { describeMicrosoftConnectStatus } from "./microsoft-store";

const MAX_TOOL_TEXT = 24_000;
const truncate = (value: string) =>
  value.length > MAX_TOOL_TEXT ? `${value.slice(0, MAX_TOOL_TEXT)}…` : value;

type IConnectTool = {
  name: string;
  title: string;
  description: string;
  replay: "safe" | "unsafe";
  inputSchema: z.ZodObject<z.ZodRawShape>;
};

const connectInputSchema = (tool: IConnectTool) =>
  z.object({
    workspaceId: workspaceInput.shape.workspaceId,
    ...tool.inputSchema.shape,
  });

const providerLabel = (toolName: string) =>
  toolName.startsWith("microsoft_") ? "Microsoft 365" : "Google Workspace";

const buildGoogleShellTool = (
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
      return tool.execute(
        createGoogleAccountToolContext(ctx.env, access.workspace.account_id),
        args,
      );
    },
  }) as IShellToolDefinition;

const buildMicrosoftShellTool = (
  tool: IMicrosoftToolDefinition,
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
      return tool.execute(
        createMicrosoftAccountToolContext(ctx.env, access.workspace.account_id),
        args,
      );
    },
  }) as IShellToolDefinition;

export const shellConnectTools: IShellToolDefinition[] = [
  ...googleTools.map(buildGoogleShellTool),
  ...microsoftTools.map(buildMicrosoftShellTool),
];

export type IThreadConnectDeps = {
  env: Env;
  threadId: string;
  actorId: () => string;
  isPrincipal: () => boolean;
};

const threadAccountId = async (deps: IThreadConnectDeps, label: string) => {
  if (!deps.isPrincipal()) {
    throw new ShellServiceError(
      `Only the workspace principal can use ${label} tools`,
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
      `Only the workspace principal can use ${label} tools`,
      403,
    );
  }
  return access.workspace.account_id;
};

const threadRegistration = (
  deps: IThreadConnectDeps,
  tool: IConnectTool,
  execute: (
    env: Env,
    accountId: string,
    args: Record<string, unknown>,
  ) => Promise<unknown>,
): ToolRegistration => {
  const label = providerLabel(tool.name);
  return {
    name: tool.name,
    description: tool.description,
    parameters: z.toJSONSchema(tool.inputSchema, { io: "input" }) as object,
    replay: tool.replay,
    execute: async args => {
      try {
        const accountId = await threadAccountId(deps, label);
        const result = await execute(
          deps.env,
          accountId,
          args as Record<string, unknown>,
        );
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
              text: `Error: ${error instanceof Error ? error.message : `${label} tool failed`}`,
            },
          ],
        };
      }
    },
  };
};

export const createThreadConnectToolRegistrations = (
  deps: IThreadConnectDeps,
): ToolRegistration[] => [
  ...googleTools.map(tool =>
    threadRegistration(deps, tool, (env, accountId, args) =>
      tool.execute(createGoogleAccountToolContext(env, accountId), args),
    ),
  ),
  ...microsoftTools.map(tool =>
    threadRegistration(deps, tool, (env, accountId, args) =>
      tool.execute(createMicrosoftAccountToolContext(env, accountId), args),
    ),
  ),
];

type IConnectResourceReader = (env: Env, accountId: string) => Promise<unknown>;

const googleResourceReaders: Record<string, IConnectResourceReader> = {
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

const microsoftResourceReaders: Record<string, IConnectResourceReader> = {
  microsoft: async (env, accountId) => ({
    connection: await describeMicrosoftConnectStatus(env, accountId),
  }),
  "microsoft-calendars": async (env, accountId) =>
    listMicrosoftCalendars({
      accessToken: await getMicrosoftAccessToken(env, accountId),
    }),
  "microsoft-drive": async (env, accountId) =>
    listMicrosoftDriveItems(
      { accessToken: await getMicrosoftAccessToken(env, accountId) },
      { top: 20 },
    ),
  "microsoft-mail": async (env, accountId) =>
    listMicrosoftMessages(
      { accessToken: await getMicrosoftAccessToken(env, accountId) },
      { top: 20 },
    ),
};

const readConnectResource = async (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  readers: Record<string, IConnectResourceReader>,
  label: string,
  leaf: string,
) => {
  const access = await requireWorkspace(env, actor, workspaceId);
  ensurePrincipal(access);
  const reader = Object.hasOwn(readers, leaf) ? readers[leaf] : undefined;
  if (!reader) throw new ShellServiceError(`Unknown ${label} resource`, 404);
  return reader(env, access.workspace.account_id);
};

export const readGoogleConnectResource = (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  leaf: string,
) =>
  readConnectResource(
    env,
    actor,
    workspaceId,
    googleResourceReaders,
    "Google",
    leaf,
  );

export const readMicrosoftConnectResource = (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  leaf: string,
) =>
  readConnectResource(
    env,
    actor,
    workspaceId,
    microsoftResourceReaders,
    "Microsoft",
    leaf,
  );
