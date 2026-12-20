import * as React from "react";
import type { IBoardCommentsApi } from "../app-types";
import { jamCommentsApi } from "./api";
import { errorText } from "./format";
import { appendReply } from "./state";
import type { CommentAnchor, CommentThread } from "./types";

function useCommentPoll(
  docId: string | undefined,
  enabled: boolean,
  refresh: () => Promise<void>,
) {
  React.useEffect(() => {
    if (!docId || !enabled) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [docId, enabled, refresh]);
}

function useCommentInitialLoad(
  docId: string | undefined,
  enabled: boolean,
  api: IBoardCommentsApi,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
  setLoadedDoc: React.Dispatch<React.SetStateAction<string | null>>,
) {
  const currentDoc = React.useRef(docId);
  React.useEffect(() => {
    currentDoc.current = docId;
    if (!docId || !enabled) return;
    let active = true;
    void api
      .loadThreads(docId)
      .then(data => {
        if (!active) return;
        setLoadedDoc(docId);
        setThreads(data.threads);
        setError("");
      })
      .catch(reason => {
        if (!active) return;
        setLoadedDoc(docId);
        setError(errorText(reason, "Could not load comments"));
      });
    return () => {
      active = false;
    };
  }, [docId, enabled, api, setThreads, setError, setLoadedDoc]);
  return currentDoc;
}

function useCommentThreads(
  docId: string | undefined,
  enabled: boolean,
  api: IBoardCommentsApi,
) {
  const [threads, setThreads] = React.useState<CommentThread[]>([]);
  const [error, setError] = React.useState("");
  const [loadedDoc, setLoadedDoc] = React.useState<string | null>(null);
  const refreshing = React.useRef(false);
  const refreshId = React.useRef(0);
  const currentDoc = useCommentInitialLoad(
    docId,
    enabled,
    api,
    setThreads,
    setError,
    setLoadedDoc,
  );

  const refresh = React.useCallback(async () => {
    if (!docId || !enabled || refreshing.current) return;
    const id = ++refreshId.current;
    refreshing.current = true;
    try {
      const data = await api.loadThreads(docId);
      if (currentDoc.current !== docId) return;
      setLoadedDoc(docId);
      setThreads(data.threads);
      setError("");
    } catch (reason) {
      if (currentDoc.current === docId) {
        setLoadedDoc(docId);
        setError(errorText(reason, "Could not load comments"));
      }
    } finally {
      if (refreshId.current === id) refreshing.current = false;
    }
  }, [docId, enabled, api, currentDoc]);

  useCommentPoll(docId, enabled, refresh);

  const loaded = Boolean(docId && loadedDoc === docId);
  return {
    threads,
    error: loaded ? error : "",
    refresh,
    setThreads,
    loaded,
  };
}

function useCommentActions(
  docId: string | undefined,
  api: IBoardCommentsApi,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) {
  const create = React.useCallback(
    async (x: number, y: number, body: string, anchor?: CommentAnchor) => {
      if (!docId) throw new Error("Comments need a cloud board");
      const data = await api.createThread(docId, x, y, body, anchor);
      setThreads(current => [data.thread, ...current]);
      return data.thread;
    },
    [api, docId, setThreads],
  );

  const reply = React.useCallback(
    async (threadId: string, body: string) => {
      if (!docId) throw new Error("Comments need a cloud board");
      const data = await api.addReply(docId, threadId, body);
      setThreads(current => appendReply(current, threadId, data.message));
      return data.message;
    },
    [api, docId, setThreads],
  );

  const resolve = React.useCallback(
    async (threadId: string) => {
      if (!docId) throw new Error("Comments need a cloud board");
      await api.resolveThread(docId, threadId, true);
      setThreads(current => current.filter(thread => thread.id !== threadId));
    },
    [api, docId, setThreads],
  );

  const remove = React.useCallback(
    async (threadId: string) => {
      if (!docId) throw new Error("Comments need a cloud board");
      await api.deleteThread(docId, threadId);
      setThreads(current => current.filter(thread => thread.id !== threadId));
    },
    [api, docId, setThreads],
  );

  return { create, reply, resolve, remove };
}

function useCommentRead(
  docId: string | undefined,
  api: IBoardCommentsApi,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) {
  return React.useCallback(
    async (threadId: string) => {
      if (!docId) return;
      await api.markThreadRead(docId, threadId);
      setThreads(current =>
        current.map(thread =>
          thread.id === threadId ? { ...thread, unread: false } : thread,
        ),
      );
    },
    [api, docId, setThreads],
  );
}

export function useComments(
  docId: string | undefined,
  enabled: boolean,
  api: IBoardCommentsApi = jamCommentsApi,
) {
  const { threads, error, refresh, setThreads, loaded } = useCommentThreads(
    docId,
    enabled,
    api,
  );
  const { create, reply, resolve, remove } = useCommentActions(
    docId,
    api,
    setThreads,
  );
  const markRead = useCommentRead(docId, api, setThreads);
  const total = threads.reduce(
    (sum, thread) => sum + thread.messages.length,
    0,
  );
  return {
    threads,
    total,
    unread: threads.filter(thread => thread.unread).length,
    error,
    refresh,
    loaded,
    create,
    reply,
    resolve,
    remove,
    markRead,
  };
}
