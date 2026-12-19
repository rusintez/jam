import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import type {
  AssistantMessage,
  Models,
  ToolResultMessage,
} from "@earendil-works/pi-ai";
import { Harness, LiveDoc, MemoryStorage } from "@earendil-works/pi-durable";
import type { Conversation, EntryRecord } from "@earendil-works/pi-durable";
import { buildBoardWire, requestText } from "@uikit/api/agent/eval-surface";
import { createEvalModels, type IEvalModelConfig } from "./model";
import {
  createEvalRegistry,
  createEvalToolState,
  type IEvalToolState,
} from "./toolset";
import type {
  IEvalScenario,
  IEvalToolCall,
  IEvalTrace,
  IEvalUsage,
} from "./types";

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const textFromContent = (content: unknown) => {
  if (!Array.isArray(content)) return "";
  return content
    .map(part => {
      const record = asRecord(part);
      return record.type === "text" && typeof record.text === "string"
        ? record.text
        : "";
    })
    .filter(Boolean)
    .join("\n");
};

const addAssistantMessage = (
  message: AssistantMessage,
  state: {
    calls: IEvalToolCall[];
    byId: Map<string, IEvalToolCall>;
    text: string;
  },
) => {
  for (const block of message.content) {
    if (block.type === "text" && block.text.trim()) state.text = block.text;
    if (block.type !== "toolCall") continue;
    const call: IEvalToolCall = {
      id: block.id,
      name: block.name,
      args: asRecord(block.arguments),
    };
    state.calls.push(call);
    state.byId.set(call.id, call);
  }
};

const attachToolResult = (
  message: ToolResultMessage,
  byId: Map<string, IEvalToolCall>,
) => {
  const call = byId.get(message.toolCallId);
  if (!call) return;
  call.result = textFromContent(message.content);
  call.isError = message.isError;
};

type IParsedTrace = {
  calls: IEvalToolCall[];
  byId: Map<string, IEvalToolCall>;
  text: string;
};

const parseTrace = (entries: readonly EntryRecord[]): IParsedTrace => {
  const state = {
    calls: [] as IEvalToolCall[],
    byId: new Map<string, IEvalToolCall>(),
    text: "",
  };
  for (const entry of entries) {
    for (const message of entry.model ?? []) {
      if (message.role === "assistant") {
        addAssistantMessage(message, state);
      } else if (message.role === "toolResult") {
        attachToolResult(message, state.byId);
      }
    }
  }
  return state;
};

const numberFrom = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const totalUsage = (state: unknown): IEvalUsage => {
  const models = asRecord(asRecord(state).models);
  let inputTokens = 0;
  let outputTokens = 0;
  let cost = 0;
  for (const value of Object.values(models)) {
    const record = asRecord(value);
    inputTokens += numberFrom(record.input);
    outputTokens += numberFrom(record.output);
    cost += numberFrom(asRecord(record.cost).total);
  }
  return { inputTokens, outputTokens, cost };
};

const buildTrace = (
  state: IEvalToolState,
  parsed: IParsedTrace,
  settled: { status: "done" | "unanswered"; reason?: string },
  failureDetail: string | undefined,
  usage: unknown,
): IEvalTrace => ({
  toolCalls: parsed.calls,
  finalText: parsed.text,
  status: settled.status,
  reason: settled.reason,
  failureDetail,
  usage: totalUsage(usage),
  imageActions: state.imageActions,
  storedAssets: [...state.storedAssets],
});

const attachmentHint = (attachments: IEvalScenario["attachments"]) => {
  const images = (attachments ?? []).filter(attachment =>
    attachment.mime.startsWith("image/"),
  );
  if (!images.length) return "";
  const list = images
    .map(
      attachment => `${attachment.id} (${attachment.name}, ${attachment.mime})`,
    )
    .join("; ");
  return `\n\nAttached image IDs (pass as referenceAttachmentIds to generate_image): ${list}`;
};

const scenarioTurns = (scenario: IEvalScenario) => {
  const hint = attachmentHint(scenario.attachments);
  return (scenario.turns ?? [scenario.prompt]).map(turn => `${turn}${hint}`);
};

const runTurns = async (
  root: Conversation,
  wire: string,
  turns: readonly string[],
) => {
  let status: "done" | "unanswered" = "unanswered";
  let reason: string | undefined;
  for (const turn of turns) {
    const submission = await root.submit(
      { type: "input", content: requestText(wire, turn, "") },
      BACKGROUND_CONTEXT,
    );
    const settled = await submission.wait(BACKGROUND_CONTEXT);
    status = settled.status;
    reason = settled.status === "unanswered" ? settled.reason : undefined;
    if (status === "unanswered") break;
  }
  return { status, reason };
};

export const runScenario = async (
  scenario: IEvalScenario,
  options: { config: IEvalModelConfig; models?: Models; liveImage?: boolean },
): Promise<{ trace: IEvalTrace; durationMs: number }> => {
  const started = Date.now();
  const models = options.models ?? createEvalModels(options.config);
  const state = createEvalToolState(scenario);
  const registry = await createEvalRegistry(state, {
    liveImage: options.liveImage,
  });
  const harness = await Harness.open(
    new MemoryStorage(),
    { models, registry },
    BACKGROUND_CONTEXT,
  );
  try {
    const root = await harness.root(BACKGROUND_CONTEXT, {
      agent: {
        model: {
          provider: options.config.provider,
          modelId: options.config.modelId,
        },
        thinkingLevel: options.config.thinkingLevel,
        maxTurns: scenario.maxTurns ?? 6,
      },
    });
    const wire = buildBoardWire(state.board, 1, null, {
      selected: state.selected,
      viewport: state.viewport,
    });
    const settled = await runTurns(root, wire, scenarioTurns(scenario));
    const view = await root.context(BACKGROUND_CONTEXT);
    const usage = await harness.usage(BACKGROUND_CONTEXT);
    const live = await harness.snapshot(LiveDoc, root.id, BACKGROUND_CONTEXT);
    const parsed = parseTrace(view.entries);
    const trace = buildTrace(
      state,
      parsed,
      settled,
      live?.runFailure?.detail,
      usage,
    );
    return { trace, durationMs: Date.now() - started };
  } finally {
    await harness.close(BACKGROUND_CONTEXT);
  }
};
