import type {
  IThreadEvent,
  IThreadMessage,
  IThreadRun,
} from "@uikit/shell-api/contracts";
import type { IFixtureThreadData } from "./fixture-data";

export type IFixtureSchedule = (callback: () => void, delayMs: number) => void;

type IFixtureRunHost = {
  threadId: string;
  thread: IFixtureThreadData;
  runId: string;
  requestId: string;
  schedule: IFixtureSchedule;
  isCanceled: (runId: string) => boolean;
  nextSeq: () => number;
  emit: (event: IThreadEvent) => void;
  updateSummary: (threadId: string, message: IThreadMessage) => void;
};

export type IFixtureRunOptions = Omit<IFixtureRunHost, "requestId">;

const thought = () => ({
  type: "thought" as const,
  text: "Reading the thread and planning the response.",
  status: "done" as const,
});

const tool = (runId: string) => ({
  type: "tool" as const,
  callId: `tool-${runId}`,
  name: "thread.context",
  status: "done" as const,
  input: '{"scope":"thread"}',
  output: "Context loaded",
});

const startRun = (host: IFixtureRunHost): IThreadRun => {
  const run: IThreadRun = {
    id: host.runId,
    threadId: host.threadId,
    requestId: host.requestId,
    status: "running",
    startedAt: Date.now(),
    finishedAt: null,
    error: null,
    parts: [],
  };
  host.thread.runs.push(run);
  host.emit({
    seq: host.nextSeq(),
    type: "run.started",
    runId: host.runId,
    requestId: host.requestId,
    startedAt: run.startedAt,
  });
  return run;
};

const finishRun = (host: IFixtureRunHost) => {
  if (host.isCanceled(host.runId)) return;
  const thoughtPart = thought();
  const toolPart = tool(host.runId);
  const messageSeq = host.nextSeq();
  const message: IThreadMessage = {
    id: `m-${host.threadId}-${messageSeq}-${host.runId}`,
    threadId: host.threadId,
    seq: messageSeq,
    authorKind: "agent",
    authorId: "agent-astra",
    authorName: "Astra",
    parts: [
      thoughtPart,
      toolPart,
      {
        type: "markdown",
        markdown:
          "Thanks — I've read the thread context. This is a fixture response from the isolated shell-ui preview.",
      },
    ],
    runId: host.runId,
    createdAt: Date.now(),
  };
  host.thread.messages.push(message);
  const run = host.thread.runs.find(item => item.id === host.runId);
  if (run) {
    run.status = "completed";
    run.finishedAt = Date.now();
    run.parts = [thoughtPart, toolPart];
  }
  host.updateSummary(host.threadId, message);
  host.emit({ seq: messageSeq, type: "message.created", message });
  host.emit({
    seq: host.nextSeq(),
    type: "run.completed",
    runId: host.runId,
    finishedAt: Date.now(),
  });
};

const scheduleStep = (
  host: IFixtureRunHost,
  delay: number,
  step: (run: IFixtureRunHost) => void,
) => {
  host.schedule(() => {
    if (host.isCanceled(host.runId)) return;
    step(host);
  }, delay);
};

export const scheduleFixtureRun = (options: IFixtureRunOptions) => {
  const host: IFixtureRunHost = {
    ...options,
    requestId: `req-${options.runId}`,
  };
  scheduleStep(host, 15, run => {
    startRun(run);
  });
  scheduleStep(host, 55, run => {
    run.emit({
      seq: run.nextSeq(),
      type: "run.thought",
      runId: run.runId,
      part: thought(),
    });
  });
  scheduleStep(host, 95, run => {
    run.emit({
      seq: run.nextSeq(),
      type: "run.progress",
      runId: run.runId,
      part: { type: "progress", text: "Drafting response…", percent: 55 },
    });
  });
  scheduleStep(host, 135, run => {
    run.emit({
      seq: run.nextSeq(),
      type: "run.tool",
      runId: run.runId,
      part: tool(run.runId),
    });
  });
  scheduleStep(host, 190, finishRun);
};
