import type {
  IMessagePart,
  IThreadEvent,
  IThreadRun,
} from "@uikit/shell-api/contracts";

const replaceOrAppendPart = (
  parts: IMessagePart[],
  part: IMessagePart,
): IMessagePart[] => {
  if (part.type === "tool") {
    const exists = parts.some(
      existing => existing.type === "tool" && existing.callId === part.callId,
    );
    return exists
      ? parts.map(existing =>
          existing.type === "tool" && existing.callId === part.callId
            ? part
            : existing,
        )
      : [...parts, part];
  }
  if (part.type === "progress") {
    let last = -1;
    parts.forEach((existing, index) => {
      if (existing.type === "progress") last = index;
    });
    if (last === -1) return [...parts, part];
    return parts.map((existing, index) => (index === last ? part : existing));
  }
  if (part.type === "approval_request") {
    const exists = parts.some(
      existing =>
        existing.type === "approval_request" &&
        existing.approvalId === part.approvalId,
    );
    return exists
      ? parts.map(existing =>
          existing.type === "approval_request" &&
          existing.approvalId === part.approvalId
            ? part
            : existing,
        )
      : [...parts, part];
  }
  return [...parts, part];
};

const updateRun = (
  runs: readonly IThreadRun[],
  runId: string,
  update: (run: IThreadRun) => IThreadRun,
  create?: () => IThreadRun,
): IThreadRun[] => {
  if (runs.some(run => run.id === runId)) {
    return runs.map(run => (run.id === runId ? update(run) : run));
  }
  return create ? [...runs, create()] : [...runs];
};

const startRun = (
  runs: readonly IThreadRun[],
  event: Extract<IThreadEvent, { type: "run.started" }>,
  threadId: string,
) =>
  updateRun(
    runs,
    event.runId,
    run => ({ ...run, status: "running", startedAt: event.startedAt }),
    () => ({
      id: event.runId,
      threadId,
      requestId: event.requestId ?? null,
      status: "running",
      startedAt: event.startedAt,
      finishedAt: null,
      error: null,
      parts: [],
    }),
  );

const appendPart = (
  runs: readonly IThreadRun[],
  runId: string,
  part: IMessagePart,
) =>
  updateRun(runs, runId, run => ({
    ...run,
    parts: replaceOrAppendPart(run.parts, part),
  }));

const finishRun = (
  runs: readonly IThreadRun[],
  event: Extract<
    IThreadEvent,
    { type: "run.completed" | "run.error" | "run.aborted" }
  >,
) =>
  updateRun(runs, event.runId, run => ({
    ...run,
    status:
      event.type === "run.completed"
        ? "completed"
        : event.type === "run.aborted"
          ? "aborted"
          : "error",
    finishedAt: event.finishedAt,
    error: event.type === "run.error" ? event.error : null,
    usage: event.usage ?? run.usage,
  }));

const PART_EVENT_TYPES = new Set<string>([
  "run.thought",
  "run.progress",
  "run.tool",
  "run.approval_requested",
  "run.approval_resolved",
  "run.artifact",
]);

const FINISH_EVENT_TYPES = new Set<string>([
  "run.completed",
  "run.error",
  "run.aborted",
]);

export const applyRunEvent = (
  runs: readonly IThreadRun[],
  event: IThreadEvent,
  threadId = "",
): IThreadRun[] => {
  if (event.type === "run.started") return startRun(runs, event, threadId);
  if (PART_EVENT_TYPES.has(event.type)) {
    const partEvent = event as Extract<IThreadEvent, { part: unknown }> & {
      runId: string;
      part: IMessagePart;
    };
    return appendPart(runs, partEvent.runId, partEvent.part);
  }
  if (FINISH_EVENT_TYPES.has(event.type)) {
    return finishRun(
      runs,
      event as Extract<
        IThreadEvent,
        { type: "run.completed" | "run.error" | "run.aborted" }
      >,
    );
  }
  return [...runs];
};

export const activeRuns = (runs: readonly IThreadRun[]) =>
  runs.filter(run => run.status === "running" || run.status === "queued");
