import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import type {
  EntryId,
  EntryRecord,
  LiveState,
} from "@earendil-works/pi-durable";
import type { Message, UserMessage } from "@earendil-works/pi-ai";
import type { ConversationView } from "@earendil-works/pi-durable";
import type { PiHarness } from "agents/harness/pi";
import type {
  IThreadEvent,
  IThreadMessage,
  IThreadRun,
  ITokenUsage,
} from "../contracts";
import type { IThreadRow } from "../db/rows";
import type { Env } from "../env";
import {
  commentAgentResponseText,
  type ICommentRunHooks,
} from "../artifacts/agent-comments";
import { loadPiMessages } from "./context";
import type { PiSubmitOptions } from "agents/harness/pi";
import type { IModelRunSettings } from "../model-settings";
import { MAX_TURNS_PER_RUN } from "./limits";
import { activeToolName, partsFrom, usageFrom } from "./pi-parts";
import {
  createRunMessageState,
  syncRunMessage,
  type IRunMessageState,
} from "./pi-message";
import { appendEvent, saveRun, type IThreadSql } from "./store";

export type IPiTurnHost = {
  env: Env;
  sql: IThreadSql;
  harness: () => PiHarness;
  thread: IThreadRow;
  runId: string;
  requestId: string;
  userMessageId: string;
  userInput: UserMessage["content"];
  resolveModel: () => Promise<IModelRunSettings>;
  broadcast: (event: IThreadEvent) => void;
  onActivityChange?: () => void;
  commitSummary: (message: IThreadMessage) => Promise<void>;
  submitOptions?: Pick<PiSubmitOptions, "entry" | "onAbort">;
  commentReply?: ICommentRunHooks;
};

const seedRoot = async (host: IPiTurnHost, harness: PiHarness) => {
  const prior = await loadPiMessages(
    host.env,
    host.thread.id,
    host.sql,
    host.userMessageId,
  );
  const seed = prior
    .filter(
      (message): message is Message =>
        message.role === "user" || message.role === "assistant",
    )
    .map(message => ({
      kind: message.role === "assistant" ? "pi.assistant" : "pi.user",
      model: [message],
    }));
  await harness.root({
    init: async (tx, conversationId) => {
      for (const entry of seed) {
        await tx.appendEntry(conversationId, entry as never);
      }
    },
  });
};

const enforceTurnLimit = async (harness: PiHarness) => {
  const root = harness.session();
  const conversation = await harness.conversation(root.id);
  await conversation.configure(
    { maxTurns: MAX_TURNS_PER_RUN },
    BACKGROUND_CONTEXT,
  );
};

const emitProgress = (
  host: IPiTurnHost,
  state: { last: string },
  text: string,
  percent?: number,
) => {
  if (state.last === text) return;
  state.last = text;
  host.broadcast(
    appendEvent(host.sql, "run.progress", {
      runId: host.runId,
      part: {
        type: "progress",
        text,
        ...(percent === undefined ? {} : { percent }),
      },
    }),
  );
  host.commentReply?.onProgress(text);
};

const finishRun = (
  host: IPiTurnHost,
  run: IThreadRun,
  status: IThreadRun["status"],
  error: string | null,
  usage?: ITokenUsage,
) => {
  run.status = status;
  run.finishedAt = Date.now();
  run.error = error;
  if (usage) run.usage = usage;
  run.parts =
    status === "completed"
      ? [{ type: "thought", text: "Completed response.", status: "done" }]
      : [];
  saveRun(host.sql, run);
  const event =
    status === "completed"
      ? {
          type: "run.completed" as const,
          runId: run.id,
          finishedAt: run.finishedAt,
        }
      : status === "aborted"
        ? {
            type: "run.aborted" as const,
            runId: run.id,
            finishedAt: run.finishedAt,
          }
        : {
            type: "run.error" as const,
            runId: run.id,
            error: error ?? "Run failed",
            finishedAt: run.finishedAt,
          };
  host.broadcast(
    appendEvent(host.sql, event.type, {
      ...event,
      ...(usage ? { usage } : {}),
    }),
  );
  host.onActivityChange?.();
};

const liveDocOf = (docs: Readonly<Record<string, unknown>>) =>
  docs["pi.live"] as LiveState | undefined;

const syncFromView = (
  host: IPiTurnHost,
  state: IRunMessageState,
  entries: readonly EntryRecord[],
  live: LiveState | undefined,
  baseline: EntryId,
  progress: { last: string },
  force = false,
) => {
  syncRunMessage(
    {
      sql: host.sql,
      threadId: host.thread.id,
      runId: host.runId,
      broadcast: host.broadcast,
    },
    state,
    partsFrom(entries, live, baseline),
    force,
  );
  const tool = activeToolName(live);
  if (tool) emitProgress(host, progress, `Running ${tool}…`, 55);
};

const ensureRun = (host: IPiTurnHost): IThreadRun => {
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
  host.onActivityChange?.();
  return run;
};

const notifyCommentFinish = async (
  host: IPiTurnHost,
  run: IThreadRun,
  messageState: IRunMessageState,
) => {
  if (!host.commentReply) return;
  const status =
    run.status === "completed" || run.status === "aborted"
      ? run.status
      : "error";
  try {
    await host.commentReply.onFinish({
      status,
      text: commentAgentResponseText(messageState.message?.parts),
      error: run.error ?? null,
    });
  } catch (error) {
    console.error("comment reply finish hook failed", error);
  }
};

const finishResult = async (
  host: IPiTurnHost,
  run: IThreadRun,
  result: { status: string; reason?: string; text?: string },
  messageState: IRunMessageState,
  usage?: ITokenUsage,
) => {
  if (result.status === "done") {
    finishRun(host, run, "completed", null, usage);
    if (messageState.message) await host.commitSummary(messageState.message);
    await notifyCommentFinish(host, run, messageState);
    return;
  }
  const aborted = result.reason === "aborted";
  finishRun(
    host,
    run,
    aborted ? "aborted" : "error",
    aborted
      ? null
      : `${result.reason ?? "error"}${result.text ? `: ${result.text}` : ""}`,
    usage,
  );
  await notifyCommentFinish(host, run, messageState);
};

const watchView = (
  host: IPiTurnHost,
  view: ConversationView,
  baseline: EntryId,
  messageState: IRunMessageState,
  progress: { last: string },
) => {
  syncFromView(
    host,
    messageState,
    view.entries,
    liveDocOf(view.docs),
    baseline,
    progress,
  );
};

const configureModel = async (
  harness: PiHarness,
  settings: IModelRunSettings,
) => {
  const root = harness.session();
  const conversation = await harness.conversation(root.id);
  await conversation.configure(
    {
      model: { provider: "deepseek", modelId: settings.modelId },
      thinkingLevel: settings.thinkingLevel,
    },
    BACKGROUND_CONTEXT,
  );
};

const failSession = async (
  host: IPiTurnHost,
  run: IThreadRun,
  messageState: IRunMessageState,
  stopWatch: () => Promise<unknown>,
  error: unknown,
) => {
  await stopWatch().catch(() => undefined);
  finishRun(
    host,
    run,
    "error",
    error instanceof Error ? error.message : "Run failed",
  );
  await notifyCommentFinish(host, run, messageState);
};

const executeSession = async (
  host: IPiTurnHost,
  harness: PiHarness,
  run: IThreadRun,
  messageState: IRunMessageState,
  progress: { last: string },
  settings: IModelRunSettings,
) => {
  const session = harness.session();
  const baseline = (await session.messages()).at(-1)?.id ?? (0 as EntryId);
  emitProgress(host, progress, "Thinking…", 25);
  const watch = await session.watch(undefined, BACKGROUND_CONTEXT);
  watch.start(async call => {
    if (call.kind === "value") {
      watchView(host, call.value, baseline, messageState, progress);
    }
  });
  try {
    await harness.submit(host.userInput, {
      operationId: host.runId,
      whenBusy: "followUp",
      ...host.submitOptions,
    });
    const result = await session.wait(host.runId);
    await watch.stop();
    const entries = await session.messages();
    syncFromView(
      host,
      messageState,
      entries,
      undefined,
      baseline,
      progress,
      true,
    );
    const usage = usageFrom(entries, undefined, {
      id: settings.modelId,
      contextWindow: settings.contextWindow,
    });
    await finishResult(host, run, result, messageState, usage);
  } catch (error) {
    await failSession(host, run, messageState, () => watch.stop(), error);
  }
};

export const runPiTurn = async (host: IPiTurnHost) => {
  const settings = await host.resolveModel();
  const run = ensureRun(host);
  const messageState = createRunMessageState();
  const progress = { last: "" };
  const harness = host.harness();
  await seedRoot(host, harness);
  await enforceTurnLimit(harness);
  await configureModel(harness, settings);
  await executeSession(host, harness, run, messageState, progress, settings);
};
