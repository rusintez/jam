import {
  CompactionTask,
  createRegistry,
  GenerationTask,
  ToolTask,
  hook,
  type ToolRegistration,
} from "@earendil-works/pi-durable";
import { WebSockets } from "agents/websockets";
import { webSearchTool } from "agents/websearch/pi";
import { webFetchTool } from "agents/webfetch/pi";
import { createWebSearchSource } from "../web-search";
import type { Env } from "../env";
import { toolText } from "./context";
import { SYSTEM_PROMPT } from "./prompts";

type IRegistry = ReturnType<typeof createRegistry>;

export const createAgentWebSockets = (host: {
  events: (after: number) => unknown[];
}) =>
  new WebSockets({
    handlers: {
      onConnect: connection => {
        for (const event of host.events(0)) {
          connection.send(JSON.stringify({ type: "event", event }));
        }
      },
      onMessage: (connection, message) => {
        if (typeof message !== "string") return false;
        try {
          const data = JSON.parse(message) as { after?: number };
          if (typeof data.after === "number") {
            for (const event of host.events(data.after)) {
              connection.send(JSON.stringify({ type: "event", event }));
            }
          }
        } catch {
          // Ignore malformed client frames.
        }
        return true;
      },
    },
  });

export const installAgentEventHooks = (host: {
  registry: IRegistry;
  addEvent: (kind: string, data: unknown) => void;
}) => {
  host.registry.install({
    name: "agent-events",
    hooks: [
      hook(GenerationTask, {
        afterResponse: message => {
          const text = message.content
            .filter(part => part.type === "thinking")
            .map(part => (part.type === "thinking" ? part.thinking : ""))
            .join("\n");
          if (text) host.addEvent("reasoning", { text });
          return undefined;
        },
      }),
      hook(ToolTask, {
        beforeTool: call => {
          host.addEvent("tool", {
            callId: call.id,
            name: call.name,
            status: "running",
            input: call.arguments,
          });
          return undefined;
        },
        afterTool: (call, result) => {
          host.addEvent("tool", {
            callId: call.id,
            name: call.name,
            status: result.isError ? "error" : "done",
            output: toolText(result.output),
          });
          return result;
        },
      }),
    ],
  });
};

export const installBoardTooling = (host: {
  registry: IRegistry;
  env: Env;
  captureBoardBoundary: (reason: string) => void;
  agentTools: () => ToolRegistration[];
  addEvent: (kind: string, data: unknown) => void;
}) => {
  host.registry.install({
    name: "web",
    tools: [
      webSearchTool({
        source: createWebSearchSource(host.env.AI),
        limit: 5,
        timeoutMs: 25_000,
      }),
      webFetchTool({ binding: host.env.AI }),
    ],
  });
  host.registry.install({
    name: "compaction-memory",
    hooks: [
      hook(CompactionTask, {
        beforeCompact: compaction => {
          host.captureBoardBoundary(compaction.reason);
          return undefined;
        },
      }),
    ],
  });
  installAgentEventHooks({ registry: host.registry, addEvent: host.addEvent });
  host.registry.install({
    name: "board",
    sections: [{ key: "preamble", render: () => SYSTEM_PROMPT, tag: false }],
    tools: host.agentTools(),
  });
};
