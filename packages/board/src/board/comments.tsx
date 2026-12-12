import "./comments.css";
import * as React from "react";
import { timeoutSignal } from "./abort";
import { useEscapeClose } from "./escape-close";

export type CommentAuthor = {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

export type CommentMessage = {
  id: string;
  body: string;
  createdAt: number;
  author: CommentAuthor;
};

export type CommentThread = {
  id: string;
  x: number;
  y: number;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  resolvedAt: number | null;
  objectId: string | null;
  offsetX: number | null;
  offsetY: number | null;
  unread: boolean;
  messages: CommentMessage[];
};

type CommentUser = CommentAuthor;

const timeLabel = (timestamp: number) => {
  const minutes = Math.floor(Math.max(0, Date.now() - timestamp) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(timestamp).toLocaleDateString();
};

const displayName = (author: CommentAuthor) =>
  author.name?.trim() || author.email.split("@")[0] || "Someone";

const initials = (author: CommentAuthor) =>
  displayName(author)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 2) || "?";

const errorText = (reason: unknown, fallback: string) =>
  reason instanceof Error ? reason.message : fallback;

const readError = async (response: Response, fallback: string) => {
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  return data.error ?? fallback;
};

const loadThreads = async (docId: string) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments`,
    { signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not load comments"));
  return (await response.json()) as { threads: CommentThread[] };
};

type CommentAnchor = {
  objectId?: string;
  offsetX?: number;
  offsetY?: number;
};

const createThread = async (
  docId: string,
  x: number,
  y: number,
  body: string,
  anchor?: CommentAnchor,
) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ x, y, body, ...anchor }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not add comment"));
  return (await response.json()) as { thread: CommentThread };
};

const resolveThread = async (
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

const deleteThread = async (docId: string, threadId: string) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments/${encodeURIComponent(threadId)}`,
    { method: "DELETE", signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not delete comment"));
};

const markThreadRead = async (docId: string, threadId: string) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments/${encodeURIComponent(threadId)}/read`,
    { method: "POST", signal: timeoutSignal(10_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not mark read"));
};

const addReply = async (docId: string, threadId: string, body: string) => {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/comments/${encodeURIComponent(threadId)}/messages`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not reply"));
  return (await response.json()) as { message: CommentMessage };
};

// Lucide message-square (ISC): https://lucide.dev/icons/message-square
export function CommentIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function CommentAvatar({ author }: { author: CommentAuthor }) {
  return (
    <span className="board-comment-avatar" aria-hidden="true">
      {author.picture ? (
        <img src={author.picture} alt="" referrerPolicy="no-referrer" />
      ) : (
        initials(author)
      )}
    </span>
  );
}

const appendReply = (
  threads: CommentThread[],
  threadId: string,
  message: CommentMessage,
) =>
  threads.map(thread =>
    thread.id === threadId
      ? {
          ...thread,
          updatedAt: message.createdAt,
          unread: false,
          messages: [...thread.messages, message],
        }
      : thread,
  );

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
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
  setLoadedDoc: React.Dispatch<React.SetStateAction<string | null>>,
) {
  const currentDoc = React.useRef(docId);
  React.useEffect(() => {
    currentDoc.current = docId;
    if (!docId || !enabled) return;
    let active = true;
    void loadThreads(docId)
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
  }, [docId, enabled, setThreads, setError, setLoadedDoc]);
  return currentDoc;
}

function useCommentThreads(docId: string | undefined, enabled: boolean) {
  const [threads, setThreads] = React.useState<CommentThread[]>([]);
  const [error, setError] = React.useState("");
  const [loadedDoc, setLoadedDoc] = React.useState<string | null>(null);
  const refreshing = React.useRef(false);
  const refreshId = React.useRef(0);
  const currentDoc = useCommentInitialLoad(
    docId,
    enabled,
    setThreads,
    setError,
    setLoadedDoc,
  );

  const refresh = React.useCallback(async () => {
    if (!docId || !enabled || refreshing.current) return;
    const id = ++refreshId.current;
    refreshing.current = true;
    try {
      const data = await loadThreads(docId);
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
  }, [docId, enabled, currentDoc]);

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
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) {
  const create = React.useCallback(
    async (x: number, y: number, body: string, anchor?: CommentAnchor) => {
      if (!docId) throw new Error("Comments need a cloud board");
      const data = await createThread(docId, x, y, body, anchor);
      setThreads(current => [data.thread, ...current]);
      return data.thread;
    },
    [docId, setThreads],
  );

  const reply = React.useCallback(
    async (threadId: string, body: string) => {
      if (!docId) throw new Error("Comments need a cloud board");
      const data = await addReply(docId, threadId, body);
      setThreads(current => appendReply(current, threadId, data.message));
      return data.message;
    },
    [docId, setThreads],
  );

  const resolve = React.useCallback(
    async (threadId: string) => {
      if (!docId) throw new Error("Comments need a cloud board");
      await resolveThread(docId, threadId, true);
      setThreads(current => current.filter(thread => thread.id !== threadId));
    },
    [docId, setThreads],
  );

  const remove = React.useCallback(
    async (threadId: string) => {
      if (!docId) throw new Error("Comments need a cloud board");
      await deleteThread(docId, threadId);
      setThreads(current => current.filter(thread => thread.id !== threadId));
    },
    [docId, setThreads],
  );

  return { create, reply, resolve, remove };
}

function useCommentRead(
  docId: string | undefined,
  setThreads: React.Dispatch<React.SetStateAction<CommentThread[]>>,
) {
  return React.useCallback(
    async (threadId: string) => {
      if (!docId) return;
      await markThreadRead(docId, threadId);
      setThreads(current =>
        current.map(thread =>
          thread.id === threadId ? { ...thread, unread: false } : thread,
        ),
      );
    },
    [docId, setThreads],
  );
}

export function useComments(docId: string | undefined, enabled: boolean) {
  const { threads, error, refresh, setThreads, loaded } = useCommentThreads(
    docId,
    enabled,
  );
  const { create, reply, resolve, remove } = useCommentActions(
    docId,
    setThreads,
  );
  const markRead = useCommentRead(docId, setThreads);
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

export function CommentPins({
  threads,
  selectedId,
  onSelect,
}: {
  threads: CommentThread[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      {threads.map(thread => (
        <button
          key={thread.id}
          type="button"
          className="board-comment-pin"
          data-selected={selectedId === thread.id ? "" : undefined}
          data-unread={thread.unread ? "" : undefined}
          style={{ left: thread.x, top: thread.y }}
          aria-label={`${thread.messages.length} ${
            thread.messages.length === 1 ? "comment" : "comments"
          }`}
          title={thread.messages[0]?.body}
          onPointerDown={event => {
            event.preventDefault();
            event.stopPropagation();
            onSelect(thread.id);
          }}
        >
          <span>{thread.messages.length}</span>
        </button>
      ))}
    </>
  );
}

function commentPosition({
  screen,
  width = 360,
}: {
  screen: { x: number; y: number };
  width?: number;
}) {
  const left = Math.min(
    window.innerWidth - width - 16,
    Math.max(16, screen.x - width / 2),
  );
  const top = Math.max(72, Math.min(screen.y + 18, window.innerHeight - 420));
  return { left: Math.max(12, left), top };
}

function MessageList({ messages }: { messages: CommentMessage[] }) {
  return (
    <div className="board-comment-messages">
      {messages.map(message => (
        <article className="board-comment-message" key={message.id}>
          <CommentAvatar author={message.author} />
          <div>
            <header>
              <strong>{displayName(message.author)}</strong>
              <time>{timeLabel(message.createdAt)}</time>
            </header>
            <p>{message.body}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

type ComposerFormProps = {
  body: string;
  setBody: (value: string) => void;
  busy: boolean;
  error: string;
  placeholder: string;
  submitLabel: string;
  onCancel?: () => void;
  onSubmit: () => void;
};

function CommentComposerForm({
  body,
  setBody,
  busy,
  error,
  placeholder,
  submitLabel,
  onCancel,
  onSubmit,
}: ComposerFormProps) {
  return (
    <form
      className="board-comment-composer"
      onSubmit={event => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <textarea
        value={body}
        onChange={event => setBody(event.target.value)}
        placeholder={placeholder}
        rows={2}
        autoFocus
        onKeyDown={event => {
          if (event.key === "Escape" && onCancel) {
            event.preventDefault();
            onCancel();
          }
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />
      <div>
        <span>⌘Enter to send · @email to mention</span>
        <button type="submit" disabled={!body.trim() || busy}>
          {busy ? "Sending…" : submitLabel}
        </button>
      </div>
      {error ? <CommentsPaneError message={error} /> : null}
    </form>
  );
}

function CommentComposer({
  onSubmit,
  placeholder,
  submitLabel,
  onCancel,
}: {
  onSubmit: (body: string) => Promise<void>;
  placeholder: string;
  submitLabel: string;
  onCancel?: () => void;
}) {
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const submittingRef = React.useRef(false);

  const submit = async () => {
    if (!body.trim() || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onSubmit(body.trim());
      setBody("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <CommentComposerForm
      body={body}
      setBody={setBody}
      busy={busy}
      error={error}
      placeholder={placeholder}
      submitLabel={submitLabel}
      onCancel={onCancel}
      onSubmit={() => void submit()}
    />
  );
}

export function NewCommentPopover({
  screen,
  user,
  onCancel,
  onCreate,
}: {
  screen: { x: number; y: number };
  user: CommentUser;
  onCancel: () => void;
  onCreate: (body: string) => Promise<void>;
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
}: {
  user: CommentUser;
  onReply: (body: string) => Promise<void>;
}) {
  return (
    <div className="board-comment-as">
      <CommentAvatar author={user} />
      <CommentComposer
        onSubmit={onReply}
        placeholder="Reply… use @email to mention"
        submitLabel="Reply"
      />
    </div>
  );
}

export function CommentThreadPopover({
  thread,
  user,
  screen,
  onClose,
  onReply,
  onResolve,
  onDelete,
  canDelete,
}: {
  thread: CommentThread;
  user: CommentUser;
  screen: { x: number; y: number };
  onClose: () => void;
  onReply: (body: string) => Promise<void>;
  onResolve: () => Promise<void>;
  onDelete: () => Promise<void>;
  canDelete: boolean;
}) {
  const position = commentPosition({ screen });
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
      <CommentReply user={user} onReply={onReply} />
    </section>
  );
}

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

function CommentsPaneError({ message }: { message: string }) {
  return (
    <p className="board-comment-error" role="alert">
      {message}
    </p>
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
