import * as React from "react";
import type { IBoardCommentPostOptions } from "../app-types";
import { CommentAvatar } from "./avatar";
import { CommentComposer, MessageList } from "./composer";
import { commentPosition } from "./shared";
import type { CommentThread, CommentUser } from "./types";

export function NewCommentPopover({
  screen,
  user,
  onCancel,
  onCreate,
  canSendToAgent = false,
}: {
  screen: { x: number; y: number };
  user: CommentUser;
  onCancel: () => void;
  onCreate: (body: string, options?: IBoardCommentPostOptions) => Promise<void>;
  canSendToAgent?: boolean;
}) {
  const position = commentPosition({ screen });
  return (
    <section
      className="board-comment-popover board-comment-popover--new"
      style={position}
      aria-label="New comment"
    >
      <header className="board-comment-popover-head">
        <CommentAvatar author={user} />
        <strong>New comment</strong>
        <button type="button" aria-label="Close" onClick={onCancel}>
          ×
        </button>
      </header>
      <CommentComposer
        onSubmit={onCreate}
        onCancel={onCancel}
        placeholder="Leave feedback… use @email to mention"
        submitLabel="Comment"
        canSendToAgent={canSendToAgent}
      />
    </section>
  );
}

function useCommentAction() {
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const run = (action: () => Promise<void>, fallback: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    void action()
      .catch(reason =>
        setError(reason instanceof Error ? reason.message : fallback),
      )
      .finally(() => {
        busyRef.current = false;
        setBusy(false);
      });
  };
  return { error, busy, run };
}

function CommentActionButtons({
  canDelete,
  onClose,
  onResolve,
  onDelete,
}: {
  canDelete: boolean;
  onClose: () => void;
  onResolve: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const { error, busy, run } = useCommentAction();
  return (
    <>
      <button
        type="button"
        className="board-comment-resolve"
        aria-label="Resolve comment"
        title="Resolve"
        disabled={busy}
        onClick={() => run(onResolve, "Could not resolve")}
      >
        ✓
      </button>
      {canDelete ? (
        <button
          type="button"
          className="board-comment-delete"
          aria-label="Delete comment"
          title="Delete"
          onClick={() => run(onDelete, "Could not delete")}
        >
          ⌫
        </button>
      ) : null}
      <button type="button" aria-label="Close" onClick={onClose}>
        ×
      </button>
      {error ? (
        <p className="board-comment-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

function CommentThreadHeader({
  thread,
  canDelete,
  onClose,
  onResolve,
  onDelete,
}: {
  thread: CommentThread;
  canDelete: boolean;
  onClose: () => void;
  onResolve: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  return (
    <header className="board-comment-popover-head">
      <span className="board-comment-title">Thread</span>
      <span className="board-comment-count">{thread.messages.length}</span>
      <CommentActionButtons
        canDelete={canDelete}
        onClose={onClose}
        onResolve={onResolve}
        onDelete={onDelete}
      />
    </header>
  );
}

function CommentReply({
  user,
  onReply,
  canSendToAgent,
}: {
  user: CommentUser;
  onReply: (body: string, options?: IBoardCommentPostOptions) => Promise<void>;
  canSendToAgent?: boolean;
}) {
  return (
    <div className="board-comment-as">
      <CommentAvatar author={user} />
      <CommentComposer
        onSubmit={onReply}
        placeholder="Reply… use @email to mention"
        submitLabel="Reply"
        canSendToAgent={canSendToAgent}
      />
    </div>
  );
}

const useCloseOnEscape = (onClose: () => void) => {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
};

export function CommentThreadPopover({
  thread,
  user,
  screen,
  onClose,
  onReply,
  onResolve,
  onDelete,
  canDelete,
  canSendToAgent = false,
}: {
  thread: CommentThread;
  user: CommentUser;
  screen: { x: number; y: number };
  onClose: () => void;
  onReply: (body: string, options?: IBoardCommentPostOptions) => Promise<void>;
  onResolve: () => Promise<void>;
  onDelete: () => Promise<void>;
  canDelete: boolean;
  canSendToAgent?: boolean;
}) {
  const position = commentPosition({ screen });
  useCloseOnEscape(onClose);
  return (
    <section
      className="board-comment-popover"
      style={position}
      aria-label="Comment thread"
    >
      <CommentThreadHeader
        thread={thread}
        canDelete={canDelete}
        onClose={onClose}
        onResolve={onResolve}
        onDelete={onDelete}
      />
      <MessageList messages={thread.messages} />
      <CommentReply
        user={user}
        onReply={onReply}
        canSendToAgent={canSendToAgent}
      />
    </section>
  );
}
