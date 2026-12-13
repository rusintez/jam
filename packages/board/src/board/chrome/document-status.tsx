import * as React from "react";
import type { BoardUser, IBoardPresenceUser } from "../app-types";
import { AgentIcon } from "../agent-panel";
import { CommentIcon } from "../comments";
import { HistoryIcon } from "../versions";

const logoutTo = async (target: string) => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign(target);
};

const userName = (user: BoardUser) =>
  (user.name?.trim() || user.email.split("@")[0] || "You").trim();

const userInitials = (user: BoardUser) => {
  const parts = userName(user).split(/\s+/).filter(Boolean);
  const initials =
    parts.length > 1
      ? `${parts[0][0]}${parts[1][0]}`
      : (parts[0] ?? "You").slice(0, 2);
  return initials.toUpperCase().slice(0, 2);
};

function UserAvatar({ user }: { user: BoardUser }) {
  return (
    <span className="board-user-avatar" aria-hidden="true">
      {user.picture ? (
        <img src={user.picture} alt="" referrerPolicy="no-referrer" />
      ) : (
        userInitials(user)
      )}
    </span>
  );
}

function AccountMenu({
  user,
  onClose,
}: {
  user: BoardUser;
  onClose: () => void;
}) {
  return (
    <div className="board-user-menu">
      <div className="board-user-menu-head">
        <UserAvatar user={user} />
        <div>
          <strong>{userName(user)}</strong>
          <span>{user.email}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          onClose();
          void logoutTo("/login");
        }}
      >
        Switch account
      </button>
      <button
        type="button"
        onClick={() => {
          onClose();
          void logoutTo("/");
        }}
      >
        Sign out
      </button>
    </div>
  );
}

function BoardAccount({
  user,
  signInHref,
}: {
  user?: BoardUser | null;
  signInHref: string;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [open]);
  if (!user) {
    return (
      <a className="board-signin" href={signInHref}>
        Sign in
      </a>
    );
  }
  return (
    <div className="board-user" ref={ref}>
      <button
        type="button"
        className="board-user-button"
        onClick={() => setOpen(value => !value)}
        aria-label="Account menu"
        aria-expanded={open}
      >
        <UserAvatar user={user} />
      </button>
      {open ? <AccountMenu user={user} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function BoardTitle({
  title,
  readOnly,
  onTitleChange,
}: {
  title: string;
  readOnly: boolean;
  onTitleChange: (title: string) => void;
}) {
  const commit = (element: HTMLSpanElement) => {
    const next = element.textContent?.trim() ?? "";
    if (!next) {
      element.textContent = title;
      return;
    }
    onTitleChange(next);
  };
  return (
    <span
      className="board-title"
      contentEditable={!readOnly}
      suppressContentEditableWarning
      spellCheck={false}
      role={readOnly ? undefined : "textbox"}
      tabIndex={readOnly ? undefined : 0}
      aria-label="Board title"
      title={readOnly ? title : "Rename board"}
      onBlur={event => commit(event.currentTarget)}
      onKeyDown={event => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.currentTarget.textContent = title;
          event.currentTarget.blur();
        }
      }}
    >
      {title}
    </span>
  );
}

type ActionsProps = {
  readOnly: boolean;
  canShare: boolean;
  commentCount: number;
  commentUnread: number;
  commentsOpen: boolean;
  canComment: boolean;
  historyOpen: boolean;
  canHistory: boolean;
  agentOpen: boolean;
  canAgent: boolean;
  onToggleComments: () => void;
  onToggleHistory: () => void;
  onToggleAgent: () => void;
  onShare: () => void;
};

function AgentAction({ canAgent, agentOpen, onToggleAgent }: ActionsProps) {
  if (!canAgent) return null;
  return (
    <button
      type="button"
      className="board-icon-btn board-agent-button"
      aria-label="Board agent"
      aria-pressed={agentOpen}
      title="Board agent"
      onClick={onToggleAgent}
    >
      <AgentIcon />
    </button>
  );
}

function CommentAction(props: ActionsProps) {
  if (!props.canComment) return null;
  return (
    <button
      type="button"
      className="board-icon-btn board-comments-button"
      aria-label={`Comments (${props.commentCount})`}
      aria-pressed={props.commentsOpen}
      data-unread={props.commentUnread ? "" : undefined}
      title="Comments"
      onClick={props.onToggleComments}
    >
      <CommentIcon />
      {props.commentCount > 0 ? (
        <span
          className="board-comments-count"
          data-large={props.commentCount > 9 ? "" : undefined}
        >
          {props.commentCount > 99 ? "99+" : props.commentCount}
        </span>
      ) : null}
    </button>
  );
}

function HistoryAction(props: ActionsProps) {
  if (!props.canHistory) return null;
  return (
    <button
      type="button"
      className="board-icon-btn board-history-button"
      aria-label="Version history"
      aria-pressed={props.historyOpen}
      title="Version history"
      onClick={props.onToggleHistory}
    >
      <HistoryIcon />
    </button>
  );
}

function ShareAction(props: ActionsProps) {
  return (
    <>
      {props.readOnly ? (
        <span className="board-view-only">View only</span>
      ) : null}
      {props.canShare ? (
        <button
          type="button"
          className="board-share-button"
          onClick={props.onShare}
        >
          Share
        </button>
      ) : null}
    </>
  );
}

function BoardActions(props: ActionsProps) {
  return (
    <>
      <AgentAction {...props} />
      <CommentAction {...props} />
      <HistoryAction {...props} />
      <ShareAction {...props} />
    </>
  );
}

function BoardPresence({
  users,
  user,
}: {
  users: IBoardPresenceUser[];
  user?: BoardUser | null;
}) {
  const collaborators = user
    ? users.filter(person => person.userId !== user.id)
    : users;
  if (!collaborators.length) return null;
  return (
    <>
      <span className="board-status-divider" aria-hidden="true" />
      <span
        className="board-presence-avatars"
        aria-label={`${collaborators.length} collaborators online`}
      >
        {collaborators.slice(0, 4).map(person => (
          <span
            className="board-presence-avatar"
            key={person.clientId}
            style={{ background: person.color ?? "var(--b-accent)" }}
            title={person.name}
          >
            {person.picture ? (
              <img src={person.picture} alt="" referrerPolicy="no-referrer" />
            ) : (
              person.name
                .replace(/^Guest /, "")
                .slice(0, 2)
                .toUpperCase()
            )}
          </span>
        ))}
      </span>
    </>
  );
}

type DocumentStatusProps = ActionsProps & {
  title: string;
  users: IBoardPresenceUser[];
  user?: BoardUser | null;
  signInHref: string;
  onTitleChange: (title: string) => void;
};

export function DocumentStatus(props: DocumentStatusProps) {
  return (
    <div className="board-top">
      <div className="board-pill board-title-pill board-title-pill--status">
        <a
          className="board-back-arrow"
          href="/"
          aria-label="Back to files"
          title="Back to files"
        >
          ←
        </a>
        <BoardTitle
          title={props.title}
          readOnly={props.readOnly}
          onTitleChange={props.onTitleChange}
        />
        <BoardActions {...props} />
        <BoardPresence users={props.users} user={props.user} />
        <span className="board-status-divider" aria-hidden="true" />
        <BoardAccount user={props.user} signInHref={props.signInHref} />
      </div>
    </div>
  );
}
