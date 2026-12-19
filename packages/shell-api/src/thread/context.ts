import type {
  AssistantMessage,
  Message,
  ToolResultMessage,
  UserMessage,
} from "@earendil-works/pi-ai";
import type { IThreadMessage } from "../contracts";
import type { Env } from "../env";
import { contentFromParts } from "./content";
import { getMeta, listMessages, setMeta, type IThreadSql } from "./store";

const PI_MESSAGES_KEY = "pi.messages";

const ZERO_USAGE = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

const textOf = (message: IThreadMessage) =>
  message.parts
    .map(part => {
      if (part.type === "text") return part.text;
      if (part.type === "markdown") return part.markdown;
      return "";
    })
    .filter(Boolean)
    .join("\n");

export const makeAssistantMessage = (
  text: string,
  timestamp: number,
  modelId = "deepseek-flash",
): AssistantMessage => ({
  role: "assistant",
  content: [{ type: "text", text }],
  api: "openai-completions",
  provider: "deepseek",
  model: modelId,
  usage: ZERO_USAGE,
  stopReason: "stop",
  timestamp,
});

const toSeedMessage = async (
  env: Env,
  threadId: string,
  message: IThreadMessage,
): Promise<Message | null> => {
  if (message.authorKind === "agent") {
    const text = textOf(message);
    return text ? makeAssistantMessage(text, message.createdAt) : null;
  }
  const content = await contentFromParts(env, threadId, message.parts);
  const empty = typeof content === "string" ? !content : content.length === 0;
  if (empty) return null;
  const user: UserMessage = {
    role: "user",
    content,
    timestamp: message.createdAt,
  };
  return user;
};

export const loadPiMessages = async (
  env: Env,
  threadId: string,
  sql: IThreadSql,
  excludeMessageId: string | null,
): Promise<Message[]> => {
  const stored = getMeta(sql, PI_MESSAGES_KEY);
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as Message[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fall through and seed from the thread log.
    }
  }
  const seeded: Message[] = [];
  for (const message of listMessages(sql)) {
    if (message.id === excludeMessageId) continue;
    const seed = await toSeedMessage(env, threadId, message);
    if (seed) seeded.push(seed);
  }
  return seeded;
};

export const savePiMessages = (sql: IThreadSql, messages: Message[]) => {
  setMeta(sql, PI_MESSAGES_KEY, JSON.stringify(messages.slice(-80)));
};

export const userMessageOf = (
  text: string,
  timestamp: number,
): UserMessage => ({ role: "user", content: text, timestamp });

export const toolResultOf = (
  callId: string,
  name: string,
  text: string,
  isError: boolean,
): ToolResultMessage => ({
  role: "toolResult",
  toolCallId: callId,
  toolName: name,
  content: [{ type: "text", text }],
  isError,
  timestamp: Date.now(),
});
