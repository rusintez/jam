import type { EntryRecord } from "@earendil-works/pi-durable";
import {
  zAgentAction,
  zAgentActions,
  type IAgentAction,
} from "@uikit/protocol";
import { isAgentAttachment, type IAgentAttachment } from "../attachments";
import { parseJsonArray } from "../json";
import { parseSuggestionList } from "../suggestions";

export type AgentMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions: IAgentAction[];
  suggestions?: string[];
  attachments?: IAgentAttachment[];
  applied?: boolean;
  createdAt: number;
};

export type AgentRow = {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions: string;
  suggestions: string;
  attachments: string;
  applied_at: number | null;
  created_at: number;
};

export const assistantText = (message: { content: readonly unknown[] }) =>
  message.content
    .filter(part => (part as { type?: string }).type === "text")
    .map(part => String((part as { text?: string }).text ?? ""))
    .join("")
    .trim();

export const assistantActions = (message: { content: readonly unknown[] }) => {
  let actions: IAgentAction[] | undefined;
  for (const part of message.content) {
    const call = part as {
      type?: string;
      name?: string;
      arguments?: { actions?: unknown };
    };
    if (call.type !== "toolCall" || call.name !== "edit_board") continue;
    const parsed = zAgentActions.safeParse(call.arguments?.actions);
    if (parsed.success) actions = parsed.data;
  }
  return actions;
};

export const lastAssistantText = (entries: readonly EntryRecord[]) => {
  let text = "";
  for (const entry of entries) {
    for (const message of entry.model ?? []) {
      if (message.role === "assistant") {
        text = assistantText(message) || text;
      }
    }
  }
  return text;
};

export const recoverEntry = (entry: EntryRecord) => {
  let text = "";
  let actions: IAgentAction[] | undefined;
  for (const message of entry.model ?? []) {
    if (message.role !== "assistant") continue;
    text = assistantText(message) || text;
    actions = assistantActions(message) ?? actions;
  }
  if (!text && !actions) return undefined;
  return { text, actions };
};

export const recoverFromEntries = (entries: readonly EntryRecord[]) => {
  let text = "";
  let actions: IAgentAction[] = [];
  for (const entry of entries) {
    const found = recoverEntry(entry);
    if (!found) continue;
    text = found.text || text;
    actions = found.actions ?? actions;
  }
  if (!text && !actions.length) return undefined;
  return { text: text || "Recovered board edits.", actions };
};

export const parseActions = (raw: string) => {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const actions = zAgentActions.safeParse(parsed);
    if (actions.success) return actions.data;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap(action => {
      const one = zAgentAction.safeParse(action);
      return one.success ? [one.data] : [];
    });
  } catch {
    return [];
  }
};

export const messageFromRow = (row: AgentRow): AgentMessage => ({
  id: row.id,
  role: row.role,
  text: row.text,
  actions: parseActions(row.actions),
  suggestions: parseSuggestionList(row.suggestions),
  attachments: parseJsonArray<unknown>(row.attachments).filter(
    isAgentAttachment,
  ),
  applied: Boolean(row.applied_at),
  createdAt: row.created_at,
});

export const assistantMessage = (
  text: string,
  actions: IAgentAction[],
  suggestions: string[] = [],
): AgentMessage => ({
  id: crypto.randomUUID(),
  role: "assistant",
  text,
  actions,
  suggestions,
  createdAt: Date.now(),
});
