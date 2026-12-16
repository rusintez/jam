import type { Tool } from "@earendil-works/pi-ai";
import type { IMessagePart, IThreadEvent, IThreadMessage } from "../contracts";
import type { ISandboxTool } from "../sandboxes/tools";
import type { IAgentTurnHost } from "./agent-turn";
import { appendEvent, appendMessage, updateMessage } from "./store";

export type ITurnState = {
  host: IAgentTurnHost;
  parts: IMessagePart[];
  message: IThreadMessage | null;
  lastFlush: number;
};

export const createTurnState = (host: IAgentTurnHost): ITurnState => ({
  host,
  parts: [],
  message: null,
  lastFlush: 0,
});

const FLUSH_MS = 80;

export const cloneParts = (parts: IMessagePart[]): IMessagePart[] =>
  parts.map(part => ({ ...part }) as IMessagePart);

export const flushMessage = (state: ITurnState, force = false) => {
  if (!state.message && state.parts.length === 0) return;
  const now = Date.now();
  if (!force && state.message && now - state.lastFlush < FLUSH_MS) return;
  if (!state.message) {
    const created = appendMessage(state.host.sql, {
      id: `m-${state.host.runId}`,
      threadId: state.host.thread.id,
      authorKind: "agent",
      authorId: "agent-astra",
      authorName: "Astra",
      parts: cloneParts(state.parts),
      runId: state.host.runId,
      createdAt: now,
    });
    state.message = created.message;
    state.host.broadcast(created.event);
  } else {
    const updated: IThreadMessage = {
      ...state.message,
      parts: cloneParts(state.parts),
    };
    state.message = updated;
    state.host.broadcast(updateMessage(state.host.sql, updated));
  }
  state.lastFlush = now;
};

export const emitProgress = (
  state: ITurnState,
  text: string,
  percent?: number,
) => {
  state.host.broadcast(
    appendEvent(state.host.sql, "run.progress", {
      runId: state.host.runId,
      part: {
        type: "progress",
        text,
        ...(percent === undefined ? {} : { percent }),
      },
    }),
  );
};

export const piToolsOf = (tools: ISandboxTool[]): Tool[] =>
  tools.map(tool => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));

export const upsertPart = (
  state: ITurnState,
  index: number | undefined,
  create: () => IMessagePart,
  update: (part: IMessagePart) => IMessagePart,
): number => {
  if (index === undefined) {
    state.parts.push(create());
    return state.parts.length - 1;
  }
  state.parts[index] = update(state.parts[index]!);
  return index;
};

export const toolPartIndex = (state: ITurnState, callId: string) =>
  state.parts.findIndex(part => part.type === "tool" && part.callId === callId);

export type IToolPart = Extract<IMessagePart, { type: "tool" }>;

export const setToolPart = (
  state: ITurnState,
  callId: string,
  patch: Partial<IToolPart>,
  create: () => IToolPart,
) => {
  const index = toolPartIndex(state, callId);
  if (index === -1) {
    state.parts.push({ ...create(), ...patch });
    return state.parts.length - 1;
  }
  const existing = state.parts[index] as IToolPart;
  state.parts[index] = { ...existing, ...patch };
  return index;
};

export const currentEvent = (
  state: ITurnState,
  type: IThreadEvent["type"],
  payload: Record<string, unknown>,
) => appendEvent(state.host.sql, type, payload);
