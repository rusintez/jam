import type {
  AssistantMessage,
  ToolResultMessage,
  Usage,
} from "@earendil-works/pi-ai";
import type { EntryRecord, LiveState } from "@earendil-works/pi-durable";
import type { IMessagePart, ITokenUsage } from "../contracts";
import { parseWidgetArgs } from "../contracts";

type IToolIndex = Map<string, number>;

const textOfContent = (content: readonly { type: string; text?: string }[]) =>
  content
    .filter(part => part.type === "text")
    .map(part => part.text ?? "")
    .join("");

const appendThought = (
  parts: IMessagePart[],
  text: string,
  status: "streaming" | "done",
) => {
  if (!text) return;
  parts.push({ type: "thought", text, status });
};

const appendText = (parts: IMessagePart[], text: string) => {
  if (text) parts.push({ type: "markdown", markdown: text });
};

const ensureToolPart = (
  parts: IMessagePart[],
  index: IToolIndex,
  callId: string,
  name: string,
  input: string,
) => {
  const existing = index.get(callId);
  if (existing !== undefined) return existing;
  parts.push({
    type: "tool",
    callId,
    name,
    status: "running",
    input,
  });
  index.set(callId, parts.length - 1);
  return parts.length - 1;
};

const appendToolCall = (
  parts: IMessagePart[],
  index: IToolIndex,
  block: Extract<
    Extract<AssistantMessage["content"][number], { type: "toolCall" }>,
    { type: "toolCall" }
  >,
) => {
  if (block.name === "show_widget") {
    const widget = parseWidgetArgs(block.arguments);
    if (widget) {
      parts.push({ type: "widget", widget });
      return;
    }
  }
  ensureToolPart(
    parts,
    index,
    block.id,
    block.name,
    JSON.stringify(block.arguments ?? {}, null, 2),
  );
};

const applyAssistant = (
  parts: IMessagePart[],
  index: IToolIndex,
  message: AssistantMessage,
  streaming: boolean,
) => {
  for (const block of message.content) {
    if (block.type === "thinking") {
      appendThought(parts, block.thinking, streaming ? "streaming" : "done");
    }
    if (block.type === "text") appendText(parts, block.text);
    if (block.type === "toolCall") appendToolCall(parts, index, block);
  }
};
const applyToolResult = (
  parts: IMessagePart[],
  index: IToolIndex,
  message: ToolResultMessage,
) => {
  const position = index.get(message.toolCallId);
  if (position === undefined) return;
  const existing = parts[position];
  if (!existing || existing.type !== "tool") return;
  parts[position] = {
    ...existing,
    status: message.isError ? "error" : "done",
    output: textOfContent(message.content),
  };
};

const applyEntry = (
  parts: IMessagePart[],
  index: IToolIndex,
  entry: EntryRecord,
) => {
  const message = entry.model?.[0];
  if (!message) return;
  if (message.role === "assistant")
    applyAssistant(parts, index, message, false);
  if (message.role === "toolResult") applyToolResult(parts, index, message);
};

const applyLiveTools = (
  parts: IMessagePart[],
  index: IToolIndex,
  tools: LiveState["tools"],
) => {
  for (const slot of tools ?? []) {
    const position = ensureToolPart(parts, index, slot.callId, slot.name, "{}");
    const existing = parts[position] as Extract<IMessagePart, { type: "tool" }>;
    parts[position] = {
      ...existing,
      status:
        slot.status === "running" || slot.status === "done"
          ? slot.status
          : "running",
      output: slot.output ?? existing.output,
    };
  }
};

export const partsFrom = (
  entries: readonly EntryRecord[],
  live: LiveState | undefined,
  baseline: number,
): IMessagePart[] => {
  const parts: IMessagePart[] = [];
  const index: IToolIndex = new Map();
  for (const entry of entries) {
    if (entry.id > baseline) applyEntry(parts, index, entry);
  }
  const partial = live?.generation?.message as AssistantMessage | undefined;
  if (partial) applyAssistant(parts, index, partial, true);
  applyLiveTools(parts, index, live?.tools);
  return parts;
};

export type IModelInfo = { id: string; contextWindow: number };

const isAssistantMessage = (
  message: { role: string } | undefined,
): message is AssistantMessage => message?.role === "assistant";

const assistantMessagesOf = (
  entries: readonly EntryRecord[],
  live: LiveState | undefined,
) => {
  const messages = entries.flatMap(entry =>
    (entry.model ?? []).filter(isAssistantMessage),
  );
  const partial = live?.generation?.message as AssistantMessage | undefined;
  if (isAssistantMessage(partial)) messages.push(partial);
  return messages;
};

const latestAssistantUsage = (
  entries: readonly EntryRecord[],
  live: LiveState | undefined,
) => {
  const messages = assistantMessagesOf(entries, live);
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message?.usage || message.usage.totalTokens <= 0) continue;
    return { model: message.model, usage: message.usage };
  }
  return null;
};

const costFieldsOf = (usage: Usage): Partial<ITokenUsage> => {
  const total = usage.cost?.total;
  return typeof total === "number" ? { costUsd: total } : {};
};

const identityFieldsOf = (
  model: string | undefined,
  modelInfo: IModelInfo | undefined,
): Partial<ITokenUsage> => {
  const id = modelInfo?.id ?? model;
  const fields: Partial<ITokenUsage> = {};
  if (id) fields.modelId = id;
  if (modelInfo && modelInfo.contextWindow > 0) {
    fields.contextWindow = modelInfo.contextWindow;
  }
  return fields;
};

const optionalUsageFields = (
  usage: Usage,
  model: string | undefined,
  modelInfo: IModelInfo | undefined,
): Partial<ITokenUsage> => ({
  ...(usage.reasoning === undefined
    ? {}
    : { reasoningTokens: usage.reasoning }),
  ...costFieldsOf(usage),
  ...identityFieldsOf(model, modelInfo),
});

const tokenUsageOf = (
  usage: Usage,
  model: string | undefined,
  modelInfo: IModelInfo | undefined,
): ITokenUsage => ({
  inputTokens: usage.input,
  outputTokens: usage.output,
  cacheReadTokens: usage.cacheRead,
  cacheWriteTokens: usage.cacheWrite,
  totalTokens: usage.totalTokens,
  ...optionalUsageFields(usage, model, modelInfo),
});

export const usageFrom = (
  entries: readonly EntryRecord[],
  live: LiveState | undefined,
  modelInfo?: IModelInfo,
): ITokenUsage | undefined => {
  const latest = latestAssistantUsage(entries, live);
  if (!latest) return undefined;
  return tokenUsageOf(latest.usage, latest.model, modelInfo);
};

export const activeToolName = (live: LiveState | undefined): string | null => {
  const slot = live?.tools?.find(
    tool => tool.status === "running" || tool.status === "pending",
  );
  return slot?.name ?? null;
};
