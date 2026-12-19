import * as React from "react";
import type { IArtifactComment, IThreadRun } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import {
  commentIsAgent,
  groupCommentThreads,
  type ICommentThread,
} from "../../engine/studio-comments";
import { XIcon } from "lucide-react";
import { StudioAgentStatus } from "./StudioAgentStatus";
import { StudioCommentRow } from "./StudioCommentRow";
import type { IStudioFocusedThread } from "./useStudioComments";

type IStudioCommentsModalProps = {
  artifactId: string;
  versionId: string | null;
  comments: readonly IArtifactComment[];
  transport: IShellTransport;
  principal: boolean;
  meId: string;
  agentRun: IThreadRun | null;
  selectedCommentId: string | null;
  focusedThread: IStudioFocusedThread | null;
  busyId: string | null;
  resolvingAll: boolean;
  error: string;
  onClose: () => void;
  onResolve: (comment: IArtifactComment) => void;
  onResolveAll: () => void;
  onSelectComment: (commentId: string) => void;
  onChanged: () => void;
};

function CommentsModalHeader({
  title,
  resolvableOpenCount,
  showResolveAll,
  resolvingAll,
  onResolveAll,
  onClose,
}: {
  title: string;
  resolvableOpenCount: number;
  showResolveAll: boolean;
  resolvingAll: boolean;
  onResolveAll: () => void;
  onClose: () => void;
}) {
  return (
    <header className="shell-studio-comments-modal-head">
      <h3>{title}</h3>
      {showResolveAll ? (
        <button
          type="button"
          className="shell-studio-comments-resolve-all"
          disabled={resolvableOpenCount === 0 || resolvingAll}
          onClick={onResolveAll}
        >
          {resolvingAll ? "Resolving…" : "Resolve all"}
        </button>
      ) : null}
      <button
        type="button"
        className="shell-studio-comments-close"
        aria-label={
          showResolveAll ? "Close all comments" : "Close comment thread"
        }
        title={showResolveAll ? "Close all comments" : "Close comment thread"}
        onClick={onClose}
      >
        <XIcon size={16} aria-hidden="true" />
      </button>
    </header>
  );
}

const visibleCommentThreads = (
  comments: readonly IArtifactComment[],
  focusThreadId: string | null,
) => {
  const threads = groupCommentThreads(comments);
  if (!focusThreadId) return threads;
  const focused = threads.find(
    thread =>
      thread.root.id === focusThreadId ||
      thread.replies.some(reply => reply.id === focusThreadId),
  );
  return focused ? [focused] : [];
};

function CommentThreadItem({
  props,
  thread,
  focused,
  selected,
}: {
  props: IStudioCommentsModalProps;
  thread: ICommentThread;
  focused: boolean;
  selected: boolean;
}) {
  return (
    <div
      className="shell-studio-comment-thread-wrap"
      data-selected={selected ? "true" : undefined}
      onClick={() => props.onSelectComment(thread.root.id)}
    >
      <StudioCommentRow
        key={`${thread.root.id}:${focused && props.focusedThread?.autoReply ? "reply" : "view"}`}
        artifactId={props.artifactId}
        versionId={props.versionId}
        comment={thread.root}
        replies={thread.replies}
        transport={props.transport}
        principal={props.principal}
        meId={props.meId}
        busyId={props.busyId}
        selected={props.selectedCommentId === thread.root.id || focused}
        autoReply={focused && Boolean(props.focusedThread?.autoReply)}
        onResolve={props.onResolve}
        onChanged={props.onChanged}
      />
    </div>
  );
}

function CommentsModalList(props: IStudioCommentsModalProps) {
  const threads = visibleCommentThreads(
    props.comments,
    props.focusedThread?.commentId ?? null,
  );
  if (threads.length === 0) {
    return (
      <p className="shell-studio-comments-empty">
        {props.focusedThread
          ? "Comment not found."
          : "No comments yet. Click the comment icon and click the preview to add one."}
      </p>
    );
  }
  const focused = props.focusedThread !== null;
  return (
    <div className="shell-studio-comments-list">
      {threads.map(thread => (
        <CommentThreadItem
          key={thread.root.id}
          props={props}
          thread={thread}
          focused={focused}
          selected={focused || props.selectedCommentId === thread.root.id}
        />
      ))}
    </div>
  );
}

function CommentsModalBody(props: IStudioCommentsModalProps) {
  return (
    <>
      <StudioAgentStatus run={props.agentRun} />
      {props.error ? (
        <p className="shell-form-error" role="alert">
          {props.error}
        </p>
      ) : null}
      <CommentsModalList {...props} />
    </>
  );
}

export function StudioCommentsModal(props: IStudioCommentsModalProps) {
  const focused = props.focusedThread !== null;
  const title = focused ? "Comment thread" : "All comments";
  const resolvableOpenCount = props.comments.filter(
    comment =>
      comment.status === "open" &&
      !comment.parentId &&
      !commentIsAgent(comment) &&
      (props.principal || comment.authorUserId === props.meId),
  ).length;
  return (
    <aside
      className="shell-studio-comments-modal"
      data-studio-comment-surface=""
      role="dialog"
      data-focused={focused ? "true" : undefined}
      aria-label={title}
    >
      <CommentsModalHeader
        title={title}
        resolvableOpenCount={resolvableOpenCount}
        showResolveAll={!focused}
        resolvingAll={props.resolvingAll}
        onResolveAll={props.onResolveAll}
        onClose={props.onClose}
      />
      <CommentsModalBody {...props} />
    </aside>
  );
}
