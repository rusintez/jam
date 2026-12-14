import type { IAgentAction } from "@uikit/protocol";
import { assistantMessage, type AgentMessage } from "./messages";
import { parseSuggestionList } from "../suggestions";

type SqlStorage = DurableObjectState["storage"]["sql"];

export type ISuggestionsHost = {
  sql: () => SqlStorage;
  fallback: (actions?: IAgentAction[]) => string[];
  context: () => string;
  complete: (systemPrompt: string, content: string) => Promise<string | null>;
  save: (message: AgentMessage) => void;
  addEvent: (kind: string, data: unknown) => void;
  schedule: (task: Promise<unknown>) => void;
};

const SYSTEM_PROMPT =
  "You generate next-step chips for a whiteboard copilot. Return ONLY a JSON array of exactly 3 strings. Each chip must be 2-7 words, specific to the current user request, assistant reply, and board. Never use generic filler like 'Tell me more'.";

const nextSuggestions = async (
  host: ISuggestionsHost,
  message: string,
  reply: string,
) => {
  const fallback = host.fallback();
  const content = `Board: ${host.context()}

User request: ${message.slice(0, 2_000)}

Assistant reply: ${reply.slice(0, 4_000)}`;
  try {
    const text = await host.complete(SYSTEM_PROMPT, content);
    if (text === null) return fallback;
    const suggestions = parseSuggestionList(text);
    return suggestions.length ? suggestions : fallback;
  } catch {
    return fallback;
  }
};

const refreshSuggestions = async (
  host: ISuggestionsHost,
  id: string,
  message: string,
  reply: string,
) => {
  try {
    const suggestions = await nextSuggestions(host, message, reply);
    const existing = host
      .sql()
      .exec<{ suggestions: string }>(
        "SELECT suggestions FROM agent_messages WHERE id = ?",
        id,
      )
      .toArray()[0];
    if (existing?.suggestions === JSON.stringify(suggestions)) return;
    host
      .sql()
      .exec(
        "UPDATE agent_messages SET suggestions = ? WHERE id = ?",
        JSON.stringify(suggestions),
        id,
      );
    host.addEvent("suggestions", { messageId: id, suggestions });
  } catch {
    // Chips are optional; the reply already has its fallback set.
  }
};

export const publishAssistant = (
  host: ISuggestionsHost,
  message: string,
  text: string,
  actions: IAgentAction[],
) => {
  const assistant = assistantMessage(text, actions, host.fallback(actions));
  host.save(assistant);
  host.schedule(refreshSuggestions(host, assistant.id, message, text));
  return assistant;
};
