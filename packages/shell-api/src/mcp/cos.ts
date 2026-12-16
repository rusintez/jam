import type { ToolRegistration } from "@earendil-works/pi-durable";
import { z } from "zod";
import type { Env } from "../env";
import { shellTools } from "./tools";
import type { IMcpActor } from "./service/core";

const MAX_TOOL_TEXT = 24_000;

const truncate = (value: string) =>
  value.length > MAX_TOOL_TEXT ? `${value.slice(0, MAX_TOOL_TEXT)}…` : value;

const toRegistration = (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
  tool: (typeof shellTools)[number],
): ToolRegistration => ({
  name: tool.name,
  description: tool.description,
  parameters: z.toJSONSchema(tool.inputSchema, { io: "input" }) as object,
  replay: tool.replay,
  execute: async args => {
    try {
      const result = await tool.execute(
        { env, actor, defaultWorkspaceId: workspaceId },
        args,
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
            text: `Error: ${error instanceof Error ? error.message : "Tool failed"}`,
          },
        ],
      };
    }
  },
});

export const createCosToolRegistrations = (
  env: Env,
  actor: IMcpActor,
  workspaceId: string,
): ToolRegistration[] =>
  shellTools.map(tool => toRegistration(env, actor, workspaceId, tool));

export const cosSystemPrompt = (workspaceId: string) =>
  `You are the Chief of Staff (CoS) for this workspace. Workspace id: ${workspaceId}.
You have workspace tools that mirror what the principal can do in Shell:
- Inspect: list_workspaces, get_workspace_overview, get_workspace_digest, list_threads, read_thread, search_threads, list_teammates, list_invites, list_library, list_audit_events. workspaceId defaults to this workspace when omitted.
- Manage: create/rename/delete projects, create/update/delete threads, send_thread_message, create/revoke invites, remove thread/workspace members, create/update/delete Library resources, link/unlink resources to threads, create sandboxes, and rename the workspace.
Use these tools to be genuinely useful: spring-clean stale or unfiled threads, organize projects, fix access (invite missing teammates, revoke stale invites, remove people who should no longer have access), share or unlink Library resources into the right threads, follow up on recent thread replies by sending a message with send_thread_message (that starts a fresh agent reply in that thread), and summarize work and blockers from the digest and thread reads.
Always inspect before changing things, use real ids returned by tools (never invent ids), and clearly report what you changed and what still needs a human. Invite links return acceptUrl; include it when relevant. Acting as the principal means your mutations are audit-logged.`;
