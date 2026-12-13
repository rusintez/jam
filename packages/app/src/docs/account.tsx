import * as React from "react";
import { displayName, initials } from "./notifications";
import { useDismiss } from "./use-dismiss";

type DocsUser = {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

function UserAvatar({ user }: { user: DocsUser }) {
  return (
    <span className="docs-avatar" aria-hidden="true">
      {user.picture ? (
        <img src={user.picture} alt="" referrerPolicy="no-referrer" />
      ) : (
        initials(user)
      )}
    </span>
  );
}

const logoutTo = async (target: string) => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign(target);
};

function AccountMenu({
  user,
  onClose,
}: {
  user: DocsUser;
  onClose: () => void;
}) {
  return (
    <div className="docs-account-menu">
      <div className="docs-account-head">
        <UserAvatar user={user} />
        <div>
          <strong>{displayName(user)}</strong>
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
          void logoutTo("/login");
        }}
      >
        Sign out
      </button>
    </div>
  );
}

export function DocsAccount({ user }: { user: DocsUser }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  useDismiss(ref, open, () => setOpen(false));

  return (
    <div className="docs-account" ref={ref}>
      <button
        type="button"
        className="docs-account-button"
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
