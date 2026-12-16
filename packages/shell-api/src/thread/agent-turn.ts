import type { AssistantMessage, Message, Model } from "@earendil-works/pi-ai";
import type { IThreadEvent, IThreadMessage, IThreadRun } from "../contracts";
import type { IThreadRow } from "../db/rows";
import type { Env } from "../env";
import type { ISandboxTool } from "../sandboxes/tools";
import { loadPiMessages, savePiMessages, userMessageOf } from "./context";
import { pickDeepSeekModel, type createDeepSeekModels } from "./models";
import { handleStreamEvent } from "./stream-handlers";
import { appendEvent, saveRun, type IThreadSql } from "./store";
import { runToolCalls } from "./tool-runner";
import {
  createTurnState,
  emitProgress,
  flushMessage,
  piToolsOf,
  type ITurnState,
} from "./turn-state";

export type IAgentTurnHost = {
  env: Env;
  sql: IThreadSql;
  models: ReturnType<typeof createDeepSeekModels>;
  thread: IThreadRow;
  tools: ISandboxTool[];
  runId: string;
  requestId: string;
  userMessageId: string;
  userText: string;
  userCreatedAt: number;
  signal: AbortSignal;
  broadcast: (event: IThreadEvent) => void;
  commitSummary: (message: IThreadMessage) => Promise<void>;
};

const MAX_TURNS = 8;
const systemPrompt = () =>
  "You are Astra, a concise, practical AI teammate in a shared multi-user workspace thread. " +
  "Use sandbox tools for real execution work when a sandbox is linked; keep files under /workspace. " +
  "Refer to the environment only as the sandbox and never mention vendors or infrastructure providers. " +
  "Answer in clean markdown, usually a few short paragraphs or bullets. Never claim a tool succeeded unless the result says so.";

const runStreamRound = async (
  state: ITurnState,
  model: Model<"openai-completions">,
  messages: Message[],
) => {
  const round = {};
  const piTools = piToolsOf(state.host.tools);
  const stream = state.host.models.streamSimple(
    model,
    {
      systemPrompt: systemPrompt(),
      messages,
      ...(piTools.length ? { tools: piTools } : {}),
    },
    {
      maxTokens: 1600,
      temperature: 0.6,
      reasoning: "low",
      signal: state.host.signal,
    },
  );
  let final: AssistantMessage | null = null;
  for await (const event of stream) {
    if (event.type === "done") {
      final = event.message;
      continue;
    }
    if (event.type === "error") {
      throw new Error(event.error.errorMessage ?? "DeepSeek request failed");
    }
    handleStreamEvent(state, event, round);
  }
  if (!final) final = await stream.result();
  flushMessage(state, true);
  return final;
};

const runTurns = async (
  state: ITurnState,
  model: Model<"openai-completions">,
  messages: Message[],
) => {
  for (let turn = 0; turn < MAX_TURNS; turn += 1) {
    const assistant = await runStreamRound(state, model, messages);
    messages.push(assistant);
    const calls = assistant.content.filter(part => part.type === "toolCall");
    if (calls.length === 0) return;
    await runToolCalls(state, calls, messages);
    emitProgress(state, "Thinking…", 75);
  }
  throw new Error("Too many tool turns");
};

const finishTurn = async (
  state: ITurnState,
  run: IThreadRun,
  messages: Message[],
) => {
  savePiMessages(state.host.sql, messages);
  run.status = "completed";
  run.finishedAt = Date.now();
  run.parts = [
    { type: "thought", text: "Completed response.", status: "done" },
  ];
  saveRun(state.host.sql, run);
  state.host.broadcast(
    appendEvent(state.host.sql, "run.completed", {
      runId: run.id,
      finishedAt: run.finishedAt,
    }),
  );
  if (state.message) await state.host.commitSummary(state.message);
};

const failTurn = (state: ITurnState, run: IThreadRun, error: unknown) => {
  const aborted = state.host.signal.aborted;
  run.status = aborted ? "aborted" : "error";
  run.finishedAt = Date.now();
  run.error = aborted
    ? null
    : error instanceof Error
      ? error.message
      : "Run failed";
  saveRun(state.host.sql, run);
  state.host.broadcast(
    appendEvent(
      state.host.sql,
      aborted ? "run.aborted" : "run.error",
      aborted
        ? { runId: run.id, finishedAt: run.finishedAt }
        : {
            runId: run.id,
            error: run.error ?? "Run failed",
            finishedAt: run.finishedAt,
          },
    ),
  );
};

export const runAgentTurn = async (host: IAgentTurnHost) => {
  const model = pickDeepSeekModel(host.models, host.env.DEEPSEEK_MODEL);
  const run: IThreadRun = {
    id: host.runId,
    threadId: host.thread.id,
    requestId: host.requestId,
    status: "running",
    startedAt: Date.now(),
    finishedAt: null,
    error: null,
    parts: [],
  };
  saveRun(host.sql, run);
  host.broadcast(
    appendEvent(host.sql, "run.started", {
      runId: run.id,
      requestId: host.requestId,
      startedAt: run.startedAt,
    }),
  );
  const state = createTurnState(host);
  if (!model) {
    failTurn(state, run, new Error("DeepSeek model unavailable"));
    return;
  }
  try {
    const messages = loadPiMessages(host.sql, host.userMessageId);
    messages.push(userMessageOf(host.userText, host.userCreatedAt));
    emitProgress(state, "Thinking…", 25);
    await runTurns(state, model as Model<"openai-completions">, messages);
    await finishTurn(state, run, messages);
  } catch (error) {
    failTurn(state, run, error);
  }
};
