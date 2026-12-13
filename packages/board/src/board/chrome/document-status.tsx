/* Moved legacy document status; split its sections in a follow-up. */
/* oxlint-disable complexity, max-lines-per-function */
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

export function DocumentStatus({
  title,
  users,
  readOnly,
  canShare,
  user,
  signInHref,
  commentCount,
  commentUnread,
  commentsOpen,
  canComment,
  historyOpen,
  canHistory,
  agentOpen,
  canAgent,
  onToggleComments,
  onToggleHistory,
  onToggleAgent,
  onShare,
  onTitleChange,
}: {
  title: string;
  users: IBoardPresenceUser[];
  readOnly: boolean;
  canShare: boolean;
  user?: BoardUser | null;
  signInHref: string;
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
  onTitleChange: (title: string) => void;
}) {
  const [accountOpen, setAccountOpen] = React.useState(false);
  const accountRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!accountOpen) return;
    const close = (event: PointerEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [accountOpen]);

  const commitTitle = (element: HTMLSpanElement) => {
    const next = element.textContent?.trim() ?? "";
    if (!next) {
      element.textContent = title;
      return;
    }
    onTitleChange(next);
  };
  const collaborators = user
    ? users.filter(person => person.userId !== user.id)
    : users;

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
        <span
          className="board-title"
          contentEditable={!readOnly}
          suppressContentEditableWarning
          spellCheck={false}
          role={readOnly ? undefined : "textbox"}
          tabIndex={readOnly ? undefined : 0}
          aria-label="Board title"
          title={readOnly ? title : "Rename board"}
          onBlur={event => commitTitle(event.currentTarget)}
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
        {canAgent ? (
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
        ) : null}
        {canComment ? (
          <button
            type="button"
            className="board-icon-btn board-comments-button"
            aria-label={`Comments (${commentCount})`}
            aria-pressed={commentsOpen}
            data-unread={commentUnread ? "" : undefined}
            title="Comments"
            onClick={onToggleComments}
          >
            <CommentIcon />
            {commentCount > 0 ? (
              <span
                className="board-comments-count"
                data-large={commentCount > 9 ? "" : undefined}
              >
                {commentCount > 99 ? "99+" : commentCount}
              </span>
            ) : null}
          </button>
        ) : null}
        {canHistory ? (
          <button
            type="button"
            className="board-icon-btn board-history-button"
            aria-label="Version history"
            aria-pressed={historyOpen}
            title="Version history"
            onClick={onToggleHistory}
          >
            <HistoryIcon />
          </button>
        ) : null}
        {readOnly ? <span className="board-view-only">View only</span> : null}
        {canShare ? (
          <button
            type="button"
            className="board-share-button"
            onClick={onShare}
          >
            Share
          </button>
        ) : null}
        {collaborators.length ? (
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
                    <img
                      src={person.picture}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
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
        ) : null}
        <span className="board-status-divider" aria-hidden="true" />
        {user ? (
          <div className="board-user" ref={accountRef}>
            <button
              type="button"
              className="board-user-button"
              onClick={() => setAccountOpen(open => !open)}
              aria-label="Account menu"
              aria-expanded={accountOpen}
            >
              <UserAvatar user={user} />
            </button>
            {accountOpen ? (
              <AccountMenu user={user} onClose={() => setAccountOpen(false)} />
            ) : null}
          </div>
        ) : (
          <a className="board-signin" href={signInHref}>
            Sign in
          </a>
        )}
      </div>
    </div>
  );
}
