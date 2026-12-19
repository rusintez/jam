import type {
  IThreadEvent,
  IThreadMessage,
  IThreadSnapshot,
} from "@uikit/shell-api/contracts";
import { upsertMessage } from "./messages";
import { applyRunEvent } from "./runs";

const messageSummary = (message: IThreadMessage) =>
  message.parts
    .map(part => {
      if (part.type === "text") return part.text;
      if (part.type === "markdown") return part.markdown;
      return "";
    })
    .filter(Boolean)
    .join(" ");

const applyMessageEvent = (
  snapshot: IThreadSnapshot,
  event: Extract<IThreadEvent, { type: "message.created" | "message.updated" }>,
): IThreadSnapshot => {
  if (event.message.threadId !== snapshot.thread.id) return snapshot;
  const isAgent = event.message.authorKind === "agent";
  const summary = messageSummary(event.message);
  return {
    ...snapshot,
    seq: event.seq,
    messages: upsertMessage(snapshot.messages, event.message),
    thread: isAgent
      ? {
          ...snapshot.thread,
          lastMessageAt: event.message.createdAt,
          lastSummary: summary || snapshot.thread.lastSummary,
          lastAuthorName: event.message.authorName,
        }
      : snapshot.thread,
  };
};

const applyOtherEvent = (
  snapshot: IThreadSnapshot,
  event: IThreadEvent,
): IThreadSnapshot => {
  if (event.type === "thread.updated") {
    return event.thread.id === snapshot.thread.id
      ? { ...snapshot, seq: event.seq, thread: event.thread }
      : snapshot;
  }
  if (event.type === "thread.resources.updated") {
    return { ...snapshot, seq: event.seq, resourceLinks: event.resourceLinks };
  }
  if (event.type === "presence.updated") {
    return { ...snapshot, seq: event.seq, presence: event.presence };
  }
  if (event.type === "plan.updated") {
    return { ...snapshot, seq: event.seq, plan: event.plan };
  }
  return {
    ...snapshot,
    seq: event.seq,
    runs: applyRunEvent(snapshot.runs, event, snapshot.thread.id),
  };
};

export const applyThreadEventToSnapshot = (
  snapshot: IThreadSnapshot,
  event: IThreadEvent,
): IThreadSnapshot => {
  if (event.type === "snapshot") return event.snapshot;
  if (event.seq <= snapshot.seq) return snapshot;
  if (event.type === "message.created" || event.type === "message.updated") {
    return applyMessageEvent(snapshot, event);
  }
  return applyOtherEvent(snapshot, event);
};

export const addOptimisticToSnapshot = (
  snapshot: IThreadSnapshot,
  message: IThreadMessage,
): IThreadSnapshot => ({
  ...snapshot,
  messages: upsertMessage(snapshot.messages, message),
});

export const removeMessageFromSnapshot = (
  snapshot: IThreadSnapshot,
  messageId: string,
): IThreadSnapshot => ({
  ...snapshot,
  messages: snapshot.messages.filter(message => message.id !== messageId),
});
