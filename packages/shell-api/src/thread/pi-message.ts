import {
  AGENT_AUTHOR_NAME,
  AGENT_AUTHOR_USER_ID,
  type IMessagePart,
  type IThreadMessage,
} from "../contracts";
import { appendMessage, updateMessage, type IThreadSql } from "./store";

export type IRunMessageHost = {
  sql: IThreadSql;
  threadId: string;
  runId: string;
  broadcast: (event: import("../contracts").IThreadEvent) => void;
};

export type IRunMessageState = {
  message: IThreadMessage | null;
  lastKey: string;
  lastFlush: number;
};

export const createRunMessageState = (): IRunMessageState => ({
  message: null,
  lastKey: "",
  lastFlush: 0,
});

const cloneParts = (parts: IMessagePart[]): IMessagePart[] =>
  parts.map(part => ({ ...part }) as IMessagePart);

const persistMessage = (
  host: IRunMessageHost,
  state: IRunMessageState,
  parts: IMessagePart[],
  now: number,
) => {
  if (!state.message) {
    const created = appendMessage(host.sql, {
      id: `m-${host.runId}`,
      threadId: host.threadId,
      authorKind: "agent",
      authorId: AGENT_AUTHOR_USER_ID,
      authorName: AGENT_AUTHOR_NAME,
      parts: cloneParts(parts),
      runId: host.runId,
      createdAt: now,
    });
    state.message = created.message;
    host.broadcast(created.event);
    return;
  }
  const updated: IThreadMessage = {
    ...state.message,
    parts: cloneParts(parts),
  };
  state.message = updated;
  host.broadcast(updateMessage(host.sql, updated));
};

export const syncRunMessage = (
  host: IRunMessageHost,
  state: IRunMessageState,
  parts: IMessagePart[],
  force = false,
) => {
  if (parts.length === 0) return;
  const key = JSON.stringify(parts);
  if (!force && key === state.lastKey) return;
  const now = Date.now();
  if (!force && state.message && now - state.lastFlush < 80) return;
  state.lastKey = key;
  state.lastFlush = now;
  persistMessage(host, state, parts, now);
};
