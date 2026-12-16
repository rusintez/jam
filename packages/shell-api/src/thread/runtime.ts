import type { Model } from "@earendil-works/pi-ai";
import type { IThreadEvent, IThreadMessage, IThreadRun } from "../contracts";
import type { IThreadRow } from "../db/rows";
import type { Env } from "../env";
import { pickDeepSeekModel, type createDeepSeekModels } from "./models";
import {
  appendEvent,
  appendMessage,
  listMessages,
  saveRun,
  updateMessage,
  type IThreadSql,
} from "./store";

export type IRunHost = {
  env: Env;
  sql: IThreadSql;
  models: ReturnType<typeof createDeepSeekModels>;
  thread: IThreadRow;
  runId: string;
  requestId: string;
  signal: AbortSignal;
  broadcast: (event: IThreadEvent) => void;
  commitSummary: (message: IThreadMessage) => Promise<void>;
};

const SYSTEM_PROMPT =
  "You are Astra, a concise, practical AI teammate in a shared multi-user workspace thread. " +
  "Reply in clean markdown, usually a few short paragraphs or bullets. Use previous thread context. " +
  "Never mention internal implementation details or that you are a language model.";

const textOf = (message: IThreadMessage) =>
  message.parts
    .map(part => {
      if (part.type === "text") return part.text;
      if (part.type === "markdown") return part.markdown;
      return "";
    })
    .filter(Boolean)
    .join("\n");

const toPiMessage = (
  message: IThreadMessage,
  model: Model<"openai-completions">,
) => {
  const text = textOf(message) || "(empty message)";
  if (message.authorKind === "agent") {
    return {
      role: "assistant" as const,
      content: [{ type: "text" as const, text }],
      api: model.api,
      provider: model.provider,
      model: model.id,
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
      stopReason: "stop" as const,
      timestamp: message.createdAt,
    };
  }
  return { role: "user" as const, content: text, timestamp: message.createdAt };
};

const buildContext = (
  messages: IThreadMessage[],
  model: Model<"openai-completions">,
) => ({
  systemPrompt: SYSTEM_PROMPT,
  messages: messages.slice(-20).map(message => toPiMessage(message, model)),
});

const createAgentMessage = (
  host: IRunHost,
  part: { type: "markdown"; markdown: string },
): { event: IThreadEvent; message: IThreadMessage } => {
  const created = appendMessage(host.sql, {
    id: `m-${host.runId}`,
    threadId: host.thread.id,
    authorKind: "agent",
    authorId: "agent-astra",
    authorName: "Astra",
    parts: [part],
    runId: host.runId,
    createdAt: Date.now(),
  });
  host.broadcast(created.event);
  return created;
};

type IStreamState = {
  text: string;
  thinking: string;
  message: IThreadMessage | null;
  lastFlush: number;
};

const flushStreamText = (host: IRunHost, state: IStreamState) => {
  if (!state.message) {
    const created = createAgentMessage(host, {
      type: "markdown",
      markdown: state.text,
    });
    state.message = created.message;
    state.lastFlush = Date.now();
    return;
  }
  if (Date.now() - state.lastFlush < 90) return;
  const message: IThreadMessage = {
    ...state.message,
    parts: [{ type: "markdown", markdown: state.text }],
  };
  state.message = message;
  host.broadcast(updateMessage(host.sql, message));
  state.lastFlush = Date.now();
};

const finalizeStream = (
  host: IRunHost,
  state: IStreamState,
  run: IThreadRun,
) => {
  if (!state.message && state.text.trim()) {
    state.message = createAgentMessage(host, {
      type: "markdown",
      markdown: state.text,
    }).message;
  }
  if (!state.message) return;
  const message: IThreadMessage = {
    ...state.message,
    parts: [{ type: "markdown", markdown: state.text }],
  };
  state.message = message;
  host.broadcast(updateMessage(host.sql, message));
  run.parts = [
    {
      type: "thought",
      text: state.thinking || "Completed response.",
      status: "done",
    },
  ];
};

const streamTurn = async (
  host: IRunHost,
  model: Model<"openai-completions">,
  run: IThreadRun,
) => {
  const stream = host.models.streamSimple(
    model,
    buildContext(listMessages(host.sql), model),
    { maxTokens: 1400, temperature: 0.6, signal: host.signal },
  );
  const state: IStreamState = {
    text: "",
    thinking: "",
    message: null,
    lastFlush: 0,
  };
  for await (const event of stream) {
    if (event.type === "error") {
      throw new Error(event.error.errorMessage ?? "DeepSeek request failed");
    }
    if (event.type === "thinking_delta") {
      state.thinking += event.delta;
      continue;
    }
    if (event.type !== "text_delta") continue;
    state.text += event.delta;
    flushStreamText(host, state);
  }
  finalizeStream(host, state, run);
  return state;
};

const finishSuccess = async (
  host: IRunHost,
  run: IThreadRun,
  result: Awaited<ReturnType<typeof streamTurn>>,
) => {
  if (result.thinking) {
    host.broadcast(
      appendEvent(host.sql, "run.thought", {
        runId: run.id,
        part: { type: "thought", text: result.thinking, status: "done" },
      }),
    );
  }
  run.status = "completed";
  run.finishedAt = Date.now();
  saveRun(host.sql, run);
  host.broadcast(
    appendEvent(host.sql, "run.completed", {
      runId: run.id,
      finishedAt: run.finishedAt,
    }),
  );
  if (result.message) await host.commitSummary(result.message);
};

const finishFailure = async (
  host: IRunHost,
  run: IThreadRun,
  error: unknown,
) => {
  const aborted = host.signal.aborted;
  run.status = aborted ? "aborted" : "error";
  run.finishedAt = Date.now();
  run.error = aborted
    ? null
    : error instanceof Error
      ? error.message
      : "Run failed";
  saveRun(host.sql, run);
  host.broadcast(
    appendEvent(
      host.sql,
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

export const runDeepSeekTurn = async (host: IRunHost) => {
  const model = pickDeepSeekModel(host.models, host.env.DEEPSEEK_MODEL);
  const startedAt = Date.now();
  const run: IThreadRun = {
    id: host.runId,
    threadId: host.thread.id,
    requestId: host.requestId,
    status: "running",
    startedAt,
    finishedAt: null,
    error: null,
    parts: [],
  };
  saveRun(host.sql, run);
  host.broadcast(
    appendEvent(host.sql, "run.started", {
      runId: run.id,
      requestId: host.requestId,
      startedAt,
    }),
  );
  host.broadcast(
    appendEvent(host.sql, "run.progress", {
      runId: run.id,
      part: { type: "progress", text: "Generating response…", percent: 35 },
    }),
  );
  if (!model) {
    await finishFailure(host, run, new Error("DeepSeek model unavailable"));
    return;
  }
  try {
    const result = await streamTurn(
      host,
      model as Model<"openai-completions">,
      run,
    );
    if (host.signal.aborted) {
      await finishFailure(host, run, new Error("Aborted"));
      return;
    }
    await finishSuccess(host, run, result);
  } catch (error) {
    await finishFailure(host, run, error);
  }
};
