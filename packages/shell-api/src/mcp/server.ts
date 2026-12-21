import { McpServer } from "@modelcontextprotocol/server";
import { getWorkspaceHome, listUserWorkspaces } from "../db/workspaces";
import type { Env } from "../env";
import { readResource } from "./service/read";
import type { IMcpActor } from "./service/core";
import { mcpApprovalGate, type IClientApprovalContext } from "./approval-gate";
import { shellTools } from "./tools";
import type { IShellToolContext } from "./tools-base";

const INSTRUCTIONS = `Shell is your team's multiplayer AI workspace. Use these tools and resources to inspect and manage the signed-in user's accessible workspaces: projects, threads, inbox replies, teammates, invites, Library resources/sandboxes, audit history, and (when the principal connected it) the Google Workspace connector (Gmail labels and sending, app-created/public calendars, Drive/Docs/Sheets/Slides app files, Meet space settings) and the Microsoft 365 connector (Outlook mail, drafts, calendars, and OneDrive files/Word documents). Permissions mirror the signed-in user (principals manage everything; members only access shared threads). Read before mutating, use real ids returned by tools, and report what changed. Destructive actions require care. CoS can clean up the workspace, fix access via invites/removals, share/unlink resources, follow up with send_thread_message, and summarize work/blockers from digests and thread reads.`;

type IResourceSpec = {
  name: string;
  uri: string;
  title: string;
  description: string;
};

const registerReadResource = (
  server: McpServer,
  env: Env,
  actor: IMcpActor,
  spec: IResourceSpec,
) => {
  server.registerResource(
    spec.name,
    spec.uri,
    {
      title: spec.title,
      description: spec.description,
      mimeType: "application/json",
    },
    async uri => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            await readResource(env, actor, uri.href),
            null,
            2,
          ),
        },
      ],
    }),
  );
};

const googleResourceSpecs = (workspaceId: string): IResourceSpec[] => {
  const base = `shell://workspace/${workspaceId}`;
  return [
    {
      name: `workspace-google-${workspaceId}`,
      uri: `${base}/google`,
      title: "Google Workspace connection",
      description:
        "Google connector status, capabilities, limitations, and app-created calendars.",
    },
    {
      name: `workspace-google-drive-${workspaceId}`,
      uri: `${base}/google-drive`,
      title: "Google Drive app files",
      description:
        "Recent Drive files created or picked for this app (drive.file scope).",
    },
    {
      name: `workspace-google-gmail-${workspaceId}`,
      uri: `${base}/google-gmail`,
      title: "Gmail labels",
      description: "Gmail labels visible to the gmail.labels scope.",
    },
  ];
};

const microsoftResourceSpecs = (workspaceId: string): IResourceSpec[] => {
  const base = `shell://workspace/${workspaceId}`;
  return [
    {
      name: `workspace-microsoft-${workspaceId}`,
      uri: `${base}/microsoft`,
      title: "Microsoft 365 connection",
      description:
        "Microsoft connector status, capabilities, limitations, and granted scopes.",
    },
    {
      name: `workspace-microsoft-calendars-${workspaceId}`,
      uri: `${base}/microsoft-calendars`,
      title: "Outlook calendars",
      description: "Calendars visible to the connected Microsoft account.",
    },
    {
      name: `workspace-microsoft-drive-${workspaceId}`,
      uri: `${base}/microsoft-drive`,
      title: "OneDrive files",
      description: "Recent files from the connected user's OneDrive.",
    },
    {
      name: `workspace-microsoft-mail-${workspaceId}`,
      uri: `${base}/microsoft-mail`,
      title: "Outlook messages",
      description:
        "Recent inbox messages from the connected Microsoft mailbox.",
    },
  ];
};

const workspaceResourceSpecs = (workspaceId: string, principal: boolean) => {
  const base = `shell://workspace/${workspaceId}`;
  const specs: IResourceSpec[] = [
    {
      name: `workspace-overview-${workspaceId}`,
      uri: `${base}/overview`,
      title: "Workspace overview",
      description:
        "Workspace details, projects, threads, inbox, Library, and teammates.",
    },
    {
      name: `workspace-digest-${workspaceId}`,
      uri: `${base}/digest`,
      title: "Workspace digest",
      description:
        "Grouped projects, unfiled threads, inbox replies, and Library.",
    },
    {
      name: `workspace-threads-${workspaceId}`,
      uri: `${base}/threads`,
      title: "Workspace threads",
      description: "Accessible thread summaries in the workspace.",
    },
  ];
  if (principal) {
    specs.push(
      {
        name: `workspace-library-${workspaceId}`,
        uri: `${base}/library`,
        title: "Workspace Library",
        description: "Sandboxes, resources, and their linked threads.",
      },
      {
        name: `workspace-teammates-${workspaceId}`,
        uri: `${base}/teammates`,
        title: "Workspace teammates",
        description: "Account teammates and roles.",
      },
      {
        name: `workspace-invites-${workspaceId}`,
        uri: `${base}/invites`,
        title: "Pending thread invites",
        description: "Pending invites with emails, threads, and expiry.",
      },
      ...googleResourceSpecs(workspaceId),
      ...microsoftResourceSpecs(workspaceId),
    );
  }
  return specs;
};

const registerTools = (server: McpServer, env: Env, actor: IMcpActor) => {
  const ctx: IShellToolContext = { env, actor };
  for (const tool of shellTools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema as never,
        annotations: {
          readOnlyHint: tool.replay === "safe",
          destructiveHint: tool.replay === "unsafe",
        },
      },
      (async (input: unknown, mcpCtx: IClientApprovalContext) => {
        const gate = mcpApprovalGate(tool.name, input, mcpCtx);
        if (gate) return gate;
        try {
          const result = await tool.execute(ctx, input);
          return {
            content: [
              { type: "text" as const, text: JSON.stringify(result, null, 2) },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: error instanceof Error ? error.message : "Tool failed",
              },
            ],
          };
        }
      }) as never,
    );
  }
};

const registerResources = async (
  server: McpServer,
  env: Env,
  actor: IMcpActor,
) => {
  const workspaces = await listUserWorkspaces(env.DB, actor.id);
  for (const workspace of workspaces) {
    const principal = workspace.role === "principal";
    for (const spec of workspaceResourceSpecs(workspace.id, principal)) {
      registerReadResource(server, env, actor, spec);
    }
    const home = await getWorkspaceHome(env.DB, actor.id, workspace.id);
    for (const thread of home?.threads ?? []) {
      registerReadResource(server, env, actor, {
        name: `thread-${thread.id}`,
        uri: `shell://thread/${thread.id}`,
        title: thread.title,
        description:
          "Recent thread messages, collaborators, resources, and runs.",
      });
    }
  }
};

export const createShellMcpServer = async (
  env: Env,
  actor: IMcpActor,
): Promise<McpServer> => {
  const server = new McpServer(
    { name: "shell", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  );
  registerTools(server, env, actor);
  await registerResources(server, env, actor);
  return server;
};
