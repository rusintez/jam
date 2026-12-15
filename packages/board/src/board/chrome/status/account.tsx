import * as React from "react";
import type { BoardUser } from "../../app-types";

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

export function UserAvatar({ user }: { user: BoardUser }) {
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

export function BoardAccount({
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
