import * as React from "react";
import type { IBoardCommentsApi } from "@uikit/board";
import type { IBoardCommentThread } from "@uikit/shell-api/contracts";
import {
  boardThreadsToStudioComments,
  type IStudioComment,
} from "../../engine/studio-comments";

export type IBoardStudioComments = {
  comments: IStudioComment[];
  loaded: boolean;
  error: string;
  busyId: string | null;
  resolvingAll: boolean;
  resolve: (comment: IStudioComment) => void;
  resolveAll: () => void;
  reply: (
    comment: IStudioComment,
    body: string,
    sendToAgent: boolean,
  ) => Promise<void>;
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not update comments";

const useBoardThreads = (
  boardId: string,
  comments: IBoardCommentsApi | undefined,
) => {
  const [threads, setThreads] = React.useState<IBoardCommentThread[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [error, setError] = React.useState("");
  const load = React.useCallback(async () => {
    if (!comments) return;
    try {
      const data = await comments.loadThreads(boardId, true);
      setThreads(data.threads as unknown as IBoardCommentThread[]);
      setLoaded(true);
      setError("");
    } catch (nextError) {
      setLoaded(true);
      setError(errorText(nextError));
    }
  }, [boardId, comments]);
  React.useEffect(() => {
    if (!comments) return;
    queueMicrotask(() => void load());
    const unsubscribe = comments.subscribe?.(boardId, () => void load());
    return () => unsubscribe?.();
  }, [boardId, comments, load]);
  return { threads, loaded, error, setError, load };
};

const useBoardResolve = (
  boardId: string,
  comments: IBoardCommentsApi | undefined,
  load: () => Promise<void>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) => {
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const resolve = async (comment: IStudioComment) => {
    if (!comments || busyId) return;
    setBusyId(comment.id);
    setError("");
    try {
      await comments.resolveThread(
        boardId,
        comment.id,
        comment.status === "open",
      );
      await load();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setBusyId(null);
    }
  };
  return { busyId, resolve };
};

const useBoardResolveAll = (
  boardId: string,
  openThreadIds: readonly string[],
  comments: IBoardCommentsApi | undefined,
  load: () => Promise<void>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) => {
  const [resolvingAll, setResolvingAll] = React.useState(false);
  const resolveAll = async () => {
    if (!comments || resolvingAll || openThreadIds.length === 0) return;
    setResolvingAll(true);
    setError("");
    try {
      await Promise.all(
        openThreadIds.map(threadId =>
          comments.resolveThread(boardId, threadId, true),
        ),
      );
      await load();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setResolvingAll(false);
    }
  };
  return { resolvingAll, resolveAll: () => void resolveAll() };
};

const useBoardReply = (
  boardId: string,
  comments: IBoardCommentsApi | undefined,
  load: () => Promise<void>,
) => {
  const reply = React.useCallback(
    async (comment: IStudioComment, body: string, sendToAgent: boolean) => {
      if (!comments) throw new Error("Board comments are unavailable");
      await comments.addReply(
        boardId,
        comment.id,
        body,
        sendToAgent ? { sendToAgent: true } : undefined,
      );
      await load();
    },
    [boardId, comments, load],
  );
  return reply;
};

export const useBoardStudioComments = (
  boardId: string,
  commentsApi: IBoardCommentsApi | undefined,
): IBoardStudioComments => {
  const source = useBoardThreads(boardId, commentsApi);
  const single = useBoardResolve(
    boardId,
    commentsApi,
    source.load,
    source.setError,
  );
  const openThreadIds = source.threads
    .filter(thread => !thread.resolvedAt)
    .map(thread => thread.id);
  const bulk = useBoardResolveAll(
    boardId,
    openThreadIds,
    commentsApi,
    source.load,
    source.setError,
  );
  const reply = useBoardReply(boardId, commentsApi, source.load);
  const comments = React.useMemo(
    () => boardThreadsToStudioComments(source.threads),
    [source.threads],
  );
  return {
    comments,
    loaded: source.loaded,
    error: source.error,
    busyId: single.busyId,
    resolvingAll: bulk.resolvingAll,
    resolve: single.resolve,
    resolveAll: bulk.resolveAll,
    reply,
  };
};
