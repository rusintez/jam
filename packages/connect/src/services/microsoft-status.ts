import { z } from "zod";
import {
  MICROSOFT_CONNECT_LIMITATIONS,
  microsoftConnectCapabilities,
} from "../microsoft-scopes";
import {
  defineMicrosoftTool,
  type IMicrosoftToolDefinition,
} from "../microsoft-types";

export const microsoftStatusTools: IMicrosoftToolDefinition[] = [
  defineMicrosoftTool({
    name: "microsoft_connection_status",
    title: "Microsoft 365 connection status",
    description:
      "Check whether the account's Microsoft 365 connector is configured and connected, which scopes are granted, and which capabilities and limitations apply.",
    replay: "safe",
    service: "status",
    inputSchema: z.object({}),
    execute: async ctx => {
      const summary = await ctx.describeConnection();
      return {
        ...summary,
        capabilities: microsoftConnectCapabilities(summary.scopes),
        limitations: MICROSOFT_CONNECT_LIMITATIONS,
      };
    },
  }),
];
