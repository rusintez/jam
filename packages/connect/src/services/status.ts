import { z } from "zod";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";
import {
  GOOGLE_CONNECT_LIMITATIONS,
  googleConnectCapabilities,
} from "../scopes";

export const statusTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "google_connection_status",
    title: "Google connection status",
    description:
      "Check whether the account's Google Workspace connector is configured and connected, which non-sensitive scopes are granted, and which capabilities and limitations apply.",
    replay: "safe",
    service: "gmail",
    inputSchema: z.object({}),
    execute: async ctx => {
      const summary = await ctx.describeConnection();
      return {
        ...summary,
        capabilities: googleConnectCapabilities(summary.scopes),
        limitations: GOOGLE_CONNECT_LIMITATIONS,
      };
    },
  }),
];
