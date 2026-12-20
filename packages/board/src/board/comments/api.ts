import { timeoutSignal } from "../abort";
import type { IBoardCommentPostOptions, IBoardCommentsApi } from "../app-types";
import type { CommentAnchor, CommentMessage, CommentThread } from "./types";

export const readError = async (response: Response, fallback: string) => {
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  return data.error ?? fallback;
};

export const loadThreads = async (docId: string) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments`,
    { signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not load comments"));
  return (await response.json()) as { threads: CommentThread[] };
};

export const createThread = async (
  docId: string,
  x: number,
  y: number,
  body: string,
  anchor?: CommentAnchor,
  options?: IBoardCommentPostOptions,
) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        x,
        y,
        body,
        ...anchor,
        ...(options?.sendToAgent ? { sendToAgent: true } : {}),
      }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not add comment"));
  return (await response.json()) as { thread: CommentThread };
};

export const resolveThread = async (
  docId: string,
  threadId: string,
  resolved: boolean,
) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments/${encodeURIComponent(threadId)}`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ resolved }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not update comment"));
};

export const deleteThread = async (docId: string, threadId: string) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments/${encodeURIComponent(threadId)}`,
    { method: "DELETE", signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not delete comment"));
};

export const markThreadRead = async (docId: string, threadId: string) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments/${encodeURIComponent(threadId)}/read`,
    { method: "POST", signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not mark read"));
};

export const addReply = async (
  docId: string,
  threadId: string,
  body: string,
  options?: IBoardCommentPostOptions,
) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments/${encodeURIComponent(threadId)}/messages`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        body,
        ...(options?.sendToAgent ? { sendToAgent: true } : {}),
      }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not reply"));
  return (await response.json()) as { message: CommentMessage };
};

export const jamCommentsApi: IBoardCommentsApi = {
  loadThreads,
  createThread,
  addReply,
  resolveThread,
  deleteThread,
  markThreadRead,
};
