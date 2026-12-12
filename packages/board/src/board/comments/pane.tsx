import * as React from "react";
import { useEscapeClose } from "../escape-close";
import { CommentAvatar } from "./avatar";
import { displayName, timeLabel } from "./format";
import type { CommentThread } from "./types";

function CommentsEmpty({ loading = false }: { loading?: boolean }) {
  return (
    <div className="board-comments-empty" role="status">
      <p>{loading ? "Loading comments…" : "No comments yet."}</p>
      <span>
        {loading
          ? "Fetching feedback from this board."
          : "Use the comment tool to pin feedback to the board."}
      </span>
    </div>
  );
}

function CommentThreadItem({
  thread,
  onSelect,
}: {
  thread: CommentThread;
  onSelect: (id: string) => void;
}) {
  const last = thread.messages[thread.messages.length - 1];
  if (!last) return null;
  return (
    <button
      type="button"
      className="board-comments-thread"
      data-unread={thread.unread ? "" : undefined}
      onClick={() => onSelect(thread.id)}
    >
      <CommentAvatar author={last.author} />
      {thread.unread ? <span className="board-comments-unread-dot" /> : null}
      <span>
        <strong>{displayName(last.author)}</strong>
        <time>{timeLabel(last.createdAt)}</time>
        <p>{last.body}</p>
        <small>
          {thread.messages.length}{" "}
          {thread.messages.length === 1 ? "message" : "messages"}
        </small>
      </span>
    </button>
  );
}

function CommentsHeader({
  total,
  unread,
  busy,
  onClose,
}: {
  total: number;
  unread: number;
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <header aria-busy={busy}>
      <div>
        <h2 id="comments-title">Comments</h2>
        <span>
          {total} {total === 1 ? "comment" : "comments"}
          {unread ? ` · ${unread} unread` : ""}
        </span>
      </div>
      <button type="button" aria-label="Close comments" onClick={onClose}>
        ×
      </button>
    </header>
  );
}

function CommentsPaneShell({
  loaded,
  children,
}: {
  loaded: boolean;
  children: React.ReactNode;
}) {
  return (
    <aside
      className="board-comments-pane"
      aria-labelledby="comments-title"
      aria-busy={!loaded}
    >
      {children}
    </aside>
  );
}

export function CommentsPane({
  open,
  threads,
  total,
  unread,
  error,
  loaded,
  onClose,
  onSelect,
}: {
  open: boolean;
  threads: CommentThread[];
  total: number;
  unread: number;
  error: string;
  loaded: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  useEscapeClose(onClose, { enabled: open });
  const sorted = [...threads].toSorted((a, b) => b.updatedAt - a.updatedAt);
  return !open ? null : (
    <CommentsPaneShell loaded={loaded}>
      <CommentsHeader
        total={loaded ? total : 0}
        unread={loaded ? unread : 0}
        busy={!loaded}
        onClose={onClose}
      />
      {error ? (
        <p className="board-comment-error" role="alert">
          {error}
        </p>
      ) : null}
      {!loaded || !sorted.length ? (
        <CommentsEmpty loading={!loaded} />
      ) : (
        <div className="board-comments-list">
          {sorted.map(thread => (
            <CommentThreadItem
              key={thread.id}
              thread={thread}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </CommentsPaneShell>
  );
}
