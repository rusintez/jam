import * as React from "react";
import type {
  IBoardCommentEvent,
  IBoardCommentPostOptions,
  IBoardCommentsApi,
} from "../app-types";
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

function useCommentSubscription(
  docId: string | undefined,
  enabled: boolean,
  api: IBoardCommentsApi,
  refresh: () => Promise<void>,
) {
  React.useEffect(() => {
    if (!docId || !enabled || !api.subscribe) return;
    return api.subscribe(docId, (_event: IBoardCommentEvent) => {
      void refresh();
    });
  }, [api, docId, enabled, refresh]);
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

const flushPendingRefresh = (
  pending: React.MutableRefObject<boolean>,
  refreshRef: React.MutableRefObject<(() => Promise<void>) | undefined>,
) => {
  if (!pending.current) return;
  pending.current = false;
  const next = refreshRef.current;
  refreshRef.current = undefined;
  if (next) queueMicrotask(() => void next());
};

function useCommentRefresh(
  docId: string | undefined,
  enabled: boolean,
  api: IBoardCommentsApi,
  currentDoc: React.MutableRefObject<string | undefined>,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
  setLoadedDoc: React.Dispatch<React.SetStateAction<string | null>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const refreshing = React.useRef(false);
  const refreshId = React.useRef(0);
  const pending = React.useRef(false);
  const refreshRef = React.useRef<(() => Promise<void>) | undefined>(undefined);
  const refresh = React.useCallback(async () => {
    if (!docId || !enabled) return;
    if (refreshing.current) {
      pending.current = true;
      return;
    }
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
      flushPendingRefresh(pending, refreshRef);
    }
  }, [api, currentDoc, docId, enabled, setError, setLoadedDoc, setThreads]);
  React.useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);
  return refresh;
}

function useCommentThreads(
  docId: string | undefined,
  enabled: boolean,
  api: IBoardCommentsApi,
) {
  const [threads, setThreads] = React.useState<CommentThread[]>([]);
  const [error, setError] = React.useState("");
  const [loadedDoc, setLoadedDoc] = React.useState<string | null>(null);
  const currentDoc = useCommentInitialLoad(
    docId,
    enabled,
    api,
    setThreads,
    setError,
    setLoadedDoc,
  );
  const refresh = useCommentRefresh(
    docId,
    enabled,
    api,
    currentDoc,
    setThreads,
    setLoadedDoc,
    setError,
  );
  useCommentPoll(docId, enabled && !api.subscribe, refresh);
  useCommentSubscription(docId, enabled, api, refresh);
  return {
    threads,
    error: loadedDoc === docId ? error : "",
    refresh,
    setThreads,
    loaded: Boolean(docId && loadedDoc === docId),
  };
}

const useCommentCreate = (
  docId: string | undefined,
  api: IBoardCommentsApi,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) =>
  React.useCallback(
    async (
      x: number,
      y: number,
      body: string,
      anchor?: CommentAnchor,
      options?: IBoardCommentPostOptions,
    ) => {
      if (!docId) throw new Error("Comments need a cloud board");
      const data = await api.createThread(docId, x, y, body, anchor, options);
      setThreads(current => [data.thread, ...current]);
      return data.thread;
    },
    [api, docId, setThreads],
  );

const useCommentReply = (
  docId: string | undefined,
  api: IBoardCommentsApi,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) =>
  React.useCallback(
    async (
      threadId: string,
      body: string,
      options?: IBoardCommentPostOptions,
    ) => {
      if (!docId) throw new Error("Comments need a cloud board");
      const data = await api.addReply(docId, threadId, body, options);
      setThreads(current => appendReply(current, threadId, data.message));
      return data.message;
    },
    [api, docId, setThreads],
  );

const useCommentRemove = (
  docId: string | undefined,
  api: IBoardCommentsApi,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) => {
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
  return { resolve, remove };
};

function useCommentActions(
  docId: string | undefined,
  api: IBoardCommentsApi,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) {
  return {
    create: useCommentCreate(docId, api, setThreads),
    reply: useCommentReply(docId, api, setThreads),
    ...useCommentRemove(docId, api, setThreads),
  };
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
