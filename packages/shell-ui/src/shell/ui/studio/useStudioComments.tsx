import * as React from "react";
import type { IArtifactComment } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import {
  type ICommentDraft,
  type ICommentThread,
  commentIsAgent,
  groupCommentThreads,
} from "../../engine/studio-comments";

export type IStudioFocusedThread = {
  commentId: string;
  autoReply: boolean;
};

type ICommentView =
  | { kind: "menu" | "placement" }
  | { kind: "draft"; draft: ICommentDraft }
  | { kind: "bubble"; commentId: string }
  | { kind: "thread"; thread: IStudioFocusedThread }
  | { kind: "all"; commentId: string | null }
  | null;

export type IStudioCommentsState = ReturnType<typeof useStudioComments>;

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not update comments";

const useResolveOne = (
  artifactId: string,
  transport: IShellTransport,
  onChanged: (updated: IArtifactComment) => void,
  setError: (message: string) => void,
) => {
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const resolve = async (comment: IArtifactComment) => {
    if (!transport.updateArtifactComment || busyId) return;
    setBusyId(comment.id);
    setError("");
    try {
      const updated = await transport.updateArtifactComment(
        artifactId,
        comment.id,
        {
          status: comment.status === "open" ? "resolved" : "open",
        },
      );
      onChanged(updated);
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setBusyId(null);
    }
  };
  return {
    busyId,
    resolve: (comment: IArtifactComment) => void resolve(comment),
  };
};

const useResolveAll = (
  artifactId: string,
  targets: readonly IArtifactComment[],
  transport: IShellTransport,
  onChanged: () => void,
  setError: (message: string) => void,
) => {
  const [resolvingAll, setResolvingAll] = React.useState(false);
  const resolveAll = async () => {
    if (
      !transport.updateArtifactComment ||
      resolvingAll ||
      targets.length === 0
    ) {
      return;
    }
    setResolvingAll(true);
    setError("");
    try {
      await Promise.all(
        targets.map(comment =>
          transport.updateArtifactComment?.(artifactId, comment.id, {
            status: "resolved",
          }),
        ),
      );
      onChanged();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setResolvingAll(false);
    }
  };
  return {
    resolvingAll,
    resolvableOpenCount: targets.length,
    resolveAll: () => void resolveAll(),
  };
};

const commentSelection = (view: ICommentView) => {
  const focusedThread = view?.kind === "thread" ? view.thread : null;
  const selectedCommentId =
    view && "commentId" in view
      ? view.commentId
      : (focusedThread?.commentId ?? null);
  return { selectedCommentId, focusedThread };
};

const useCommentSelection = (threads: readonly ICommentThread[]) => {
  const [view, setView] = React.useState<ICommentView>(null);
  const [pinsVisible, setPinsVisible] = React.useState(true);
  const dismiss = React.useCallback(() => setView(null), []);
  const kind = view?.kind;
  const selection = commentSelection(view);
  const resolved =
    (kind === "bubble" || kind === "thread") &&
    threads.some(
      ({ root }) =>
        root.id === selection.selectedCommentId && root.status === "resolved",
    );
  if (resolved) setView(null);
  return {
    ...selection,
    pinsVisible,
    dismiss,
    active: view !== null,
    menuOpen: kind === "menu",
    commentMode: kind === "placement",
    draft: view?.kind === "draft" ? view.draft : null,
    bubbleVisible: kind === "bubble",
    modalOpen: kind === "all" || kind === "thread",
    toggleMenu: () => setView(kind === "menu" ? null : { kind: "menu" }),
    toggleCommentMode: () =>
      setView(kind === "placement" ? null : { kind: "placement" }),
    placeComment: (draft: ICommentDraft) => setView({ kind: "draft", draft }),
    created: (commentId: string) =>
      setView(current =>
        current === view
          ? { kind: "thread", thread: { commentId, autoReply: false } }
          : current,
      ),
    select: (commentId: string) => {
      if (view?.kind === "all") setView({ kind: "all", commentId });
    },
    selectPreview: (commentId: string) =>
      setView({ kind: "bubble", commentId }),
    openThread: (commentId: string, autoReply = false) =>
      setView({ kind: "thread", thread: { commentId, autoReply } }),
    openAll: () => setView({ kind: "all", commentId: null }),
    togglePins: () => {
      setPinsVisible(current => !current);
      dismiss();
    },
  };
};

export const useStudioComments = (
  artifactId: string,
  comments: readonly IArtifactComment[],
  transport: IShellTransport,
  principal: boolean,
  meId: string,
  onChanged: (updated?: IArtifactComment) => void,
) => {
  const [error, setError] = React.useState("");
  const threads = groupCommentThreads(comments);
  const selection = useCommentSelection(threads);
  const targets = comments.filter(
    comment =>
      comment.status === "open" &&
      !comment.parentId &&
      !commentIsAgent(comment) &&
      (principal || comment.authorUserId === meId),
  );
  const single = useResolveOne(artifactId, transport, onChanged, setError);
  const bulk = useResolveAll(
    artifactId,
    targets,
    transport,
    onChanged,
    setError,
  );
  return {
    ...selection,
    ...single,
    ...bulk,
    error,
    commentsCount: threads.length,
    canvasThreads: threads.filter(({ root }) => root.status === "open"),
  };
};
