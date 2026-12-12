import "./docs.css";
import * as React from "react";

type DocSummary = {
  id: string;
  title: string;
  role: "owner" | "editor" | "viewer";
  createdAt: number;
  updatedAt: number;
  thumbnailRev?: number;
};

type DocsUser = {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

type Session = { user: DocsUser | null };
type Theme = "light" | "dark";

const THEME_KEY = "uikit-board-theme";

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 18 18",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.35,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const PlusIcon = (
  <svg {...iconProps}>
    <path d="M9 4v10M4 9h10" />
  </svg>
);
const SunIcon = (
  <svg {...iconProps}>
    <circle cx="9" cy="9" r="3.2" />
    <path d="M9 1.8v1.7M9 14.5v1.7M1.8 9h1.7M14.5 9h1.7M3.9 3.9l1.2 1.2M12.9 12.9l1.2 1.2M14.1 3.9l-1.2 1.2M5.1 12.9l-1.2 1.2" />
  </svg>
);
const MoonIcon = (
  <svg {...iconProps}>
    <path d="M14.6 11.7A6.4 6.4 0 0 1 6.3 3.4 6.5 6.5 0 1 0 14.6 11.7Z" />
  </svg>
);
const MoreIcon = (
  <svg {...iconProps}>
    <path d="M9 4h.01M9 9h.01M9 14h.01" strokeWidth="2.4" />
  </svg>
);
const BellIcon = (
  <svg {...iconProps}>
    <path d="M4.5 12.5h9l-1-1.6V7a3.5 3.5 0 0 0-7 0v3.9l-1 1.6Z" />
    <path d="M7.4 14.2a1.7 1.7 0 0 0 3.2 0" />
  </svg>
);

const readTheme = (): Theme => {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
};

function useBoardTheme() {
  const [theme, setTheme] = React.useState<Theme>(readTheme);

  React.useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === THEME_KEY) setTheme(readTheme());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Theme is a local preference.
    }
    setTheme(next);
  };

  return { theme, toggle };
}

const loadDocs = async () => {
  const response = await fetch("/api/docs");
  if (!response.ok) throw new Error("Could not load boards");
  return (await response.json()) as { docs: DocSummary[] };
};

const loadRecent = async () => {
  const response = await fetch("/api/recent");
  if (!response.ok) return { docs: [] as DocSummary[] };
  return (await response.json()) as { docs: DocSummary[] };
};

const loadSession = async (): Promise<Session> => {
  const response = await fetch("/api/auth/session");
  if (!response.ok) return { user: null };
  return (await response.json()) as Session;
};

type NotificationActor = {
  name: string | null;
  email: string;
  picture: string | null;
};

type NotificationItem = {
  id: string;
  docId: string;
  threadId: string;
  kind: string;
  body: string;
  createdAt: number;
  read: boolean;
  docTitle: string;
  actor: NotificationActor | null;
};

const loadNotifications = async () => {
  const response = await fetch("/api/notifications");
  if (!response.ok)
    return { unread: 0, notifications: [] as NotificationItem[] };
  return (await response.json()) as {
    unread: number;
    notifications: NotificationItem[];
  };
};

const updatedLabel = (timestamp: number) => {
  const elapsed = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Updated ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7)
    return days === 1 ? "Updated yesterday" : `Updated ${days}d ago`;
  return `Updated ${new Date(timestamp).toLocaleDateString()}`;
};

const displayName = (user: DocsUser) =>
  (user.name?.trim() || user.email.split("@")[0] || "You").trim();

const initials = (user: DocsUser) => {
  const parts = displayName(user).split(/\s+/).filter(Boolean);
  return (
    parts.length > 1
      ? `${parts[0][0]}${parts[1][0]}`
      : (parts[0] ?? "You").slice(0, 2)
  )
    .toUpperCase()
    .slice(0, 2);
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

function DocsAccount({ user }: { user: DocsUser }) {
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

const notificationActor = (actor: NotificationActor | null) =>
  actor?.name?.trim() || actor?.email.split("@")[0] || "Someone";

function NotificationRow({
  item,
  onOpen,
}: {
  item: NotificationItem;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className="docs-notification-item"
      data-unread={item.read ? undefined : ""}
      onClick={onOpen}
    >
      <span>
        {notificationActor(item.actor)}{" "}
        {item.kind === "mention"
          ? "mentioned you"
          : item.kind === "reply"
            ? "replied"
            : "commented"}{" "}
        on <strong>{item.docTitle}</strong>
      </span>
      <small>{item.body}</small>
      <time>{updatedLabel(item.createdAt).replace("Updated ", "")}</time>
    </button>
  );
}

function NotificationMenu({
  items,
  unread,
  onMarkAll,
  onOpen,
}: {
  items: NotificationItem[];
  unread: number;
  onMarkAll: () => void;
  onOpen: (item: NotificationItem) => void;
}) {
  return (
    <div className="docs-notification-menu" role="menu">
      <header>
        <strong>Notifications</strong>
        {unread ? (
          <button type="button" onClick={onMarkAll}>
            Mark all read
          </button>
        ) : null}
      </header>
      {items.length ? (
        items.map(item => (
          <NotificationRow
            key={item.id}
            item={item}
            onOpen={() => onOpen(item)}
          />
        ))
      ) : (
        <p className="docs-notification-empty">
          Mentions and replies will show up here.
        </p>
      )}
    </div>
  );
}

function useNotificationFeed() {
  const [items, setItems] = React.useState<NotificationItem[]>([]);
  const [unread, setUnread] = React.useState(0);
  const refresh = React.useCallback(() => {
    void loadNotifications()
      .then(data => {
        setItems(data.notifications);
        setUnread(data.unread);
      })
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const openItem = (item: NotificationItem) => {
    void fetch(`/api/notifications/${item.id}/read`, {
      method: "POST",
    })
      .catch(() => undefined)
      .finally(() => window.location.assign(`/board/${item.docId}`));
  };

  const markAll = () => {
    void fetch("/api/notifications/read-all", { method: "POST" })
      .then(() => {
        setItems(current => current.map(item => ({ ...item, read: true })));
        setUnread(0);
      })
      .catch(() => undefined);
  };

  return { items, unread, refresh, openItem, markAll };
}

function Notifications() {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const { items, unread, refresh, openItem, markAll } = useNotificationFeed();
  useDismiss(ref, open, () => setOpen(false));

  return (
    <div className="docs-notifications" ref={ref}>
      <button
        type="button"
        className="docs-icon-button docs-bell"
        aria-label={`Notifications${unread ? ` (${unread})` : ""}`}
        aria-expanded={open}
        onClick={() => {
          if (!open) refresh();
          setOpen(value => !value);
        }}
      >
        {BellIcon}
        {unread ? (
          <span className="docs-notification-badge">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <NotificationMenu
          items={items}
          unread={unread}
          onMarkAll={markAll}
          onOpen={openItem}
        />
      ) : null}
    </div>
  );
}

function DocsToolbar({
  user,
  theme,
  onToggleTheme,
  onCreate,
}: {
  user: DocsUser;
  theme: Theme;
  onToggleTheme: () => void;
  onCreate: () => void;
}) {
  return (
    <header className="docs-toolbar">
      <button
        type="button"
        className="docs-icon-button"
        onClick={onCreate}
        aria-label="New board"
        title="New board"
      >
        {PlusIcon}
      </button>
      <button
        type="button"
        className="docs-icon-button"
        onClick={onToggleTheme}
        aria-label={theme === "dark" ? "Use light mode" : "Use dark mode"}
        title={theme === "dark" ? "Use light mode" : "Use dark mode"}
      >
        {theme === "dark" ? SunIcon : MoonIcon}
      </button>
      <Notifications />
      <span className="docs-tool-divider" aria-hidden="true" />
      <DocsAccount user={user} />
    </header>
  );
}

function RenameForm({
  draft,
  setDraft,
  onSave,
  onCancel,
}: {
  draft: string;
  setDraft: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const done = React.useRef(false);

  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    if (save) onSave();
    else onCancel();
  };

  return (
    <form
      className="docs-rename"
      onSubmit={event => {
        event.preventDefault();
        finish(true);
      }}
    >
      <input
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            finish(false);
          }
        }}
        aria-label="Board title"
        autoFocus
      />
    </form>
  );
}

function DocPreview({ doc }: { doc: DocSummary }) {
  return (
    <a className="docs-card-preview" href={`/board/${doc.id}`}>
      {doc.thumbnailRev ? (
        <img
          src={`/api/docs/${doc.id}/thumbnail?v=${doc.thumbnailRev}`}
          alt=""
          loading="lazy"
        />
      ) : (
        <span aria-hidden="true">{doc.title.slice(0, 1).toUpperCase()}</span>
      )}
    </a>
  );
}

function useDismiss(
  ref: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  close: () => void,
) {
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, ref, close]);
}

function CardMenuPopover({
  doc,
  onRename,
  onDuplicate,
  onDelete,
  onClose,
}: {
  doc: DocSummary;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const actions = [
    { label: "Rename", run: onRename },
    ...(doc.role === "viewer"
      ? []
      : [{ label: "Duplicate", run: onDuplicate }]),
    ...(doc.role === "owner"
      ? [{ label: "Delete", run: onDelete, danger: true }]
      : []),
  ];
  return (
    <div className="docs-card-menu-popover" role="menu">
      <a href={`/board/${doc.id}`} role="menuitem">
        Open
      </a>
      {actions.map(action => (
        <button
          key={action.label}
          type="button"
          role="menuitem"
          className={action.danger ? "docs-menu-danger" : undefined}
          onClick={() => {
            onClose();
            action.run();
          }}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

function CardMenu({
  doc,
  onRename,
  onDuplicate,
  onDelete,
}: {
  doc: DocSummary;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  useDismiss(ref, open, () => setOpen(false));

  return (
    <div className="docs-card-menu" ref={ref}>
      <button
        type="button"
        className="docs-card-more"
        onClick={() => setOpen(value => !value)}
        aria-label="Board actions"
        aria-expanded={open}
      >
        {MoreIcon}
      </button>
      {open ? (
        <CardMenuPopover
          doc={doc}
          onRename={onRename}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

function DocCardBody({
  doc,
  editing,
  draft,
  setDraft,
  onSaveRename,
  onCancelRename,
}: {
  doc: DocSummary;
  editing: boolean;
  draft: string;
  setDraft: (value: string) => void;
  onSaveRename: () => void;
  onCancelRename: () => void;
}) {
  return (
    <div className="docs-card-body">
      {editing ? (
        <RenameForm
          draft={draft}
          setDraft={setDraft}
          onSave={onSaveRename}
          onCancel={onCancelRename}
        />
      ) : (
        <a className="docs-card-title" href={`/board/${doc.id}`}>
          {doc.title}
        </a>
      )}
      <p className="docs-card-meta">
        {doc.role} · {updatedLabel(doc.updatedAt)}
      </p>
    </div>
  );
}

function DocCard({
  doc,
  editing,
  draft,
  setDraft,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onDuplicate,
  onDelete,
}: {
  doc: DocSummary;
  editing: boolean;
  draft: string;
  setDraft: (value: string) => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onSaveRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="docs-card">
      <DocPreview doc={doc} />
      {!editing ? (
        <CardMenu
          doc={doc}
          onRename={onStartRename}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      ) : null}
      <DocCardBody
        doc={doc}
        editing={editing}
        draft={draft}
        setDraft={setDraft}
        onSaveRename={onSaveRename}
        onCancelRename={onCancelRename}
      />
    </article>
  );
}

function RecentCard({ doc }: { doc: DocSummary }) {
  return (
    <article className="docs-card">
      <DocPreview doc={doc} />
      <div className="docs-card-body">
        <a className="docs-card-title" href={`/board/${doc.id}`}>
          {doc.title}
        </a>
        <p className="docs-card-meta">
          {doc.role} · {updatedLabel(doc.updatedAt)}
        </p>
      </div>
    </article>
  );
}

function RecentSection({
  docs,
  own,
}: {
  docs: DocSummary[];
  own: DocSummary[];
}) {
  const recent = docs.filter(item => !own.some(doc => doc.id === item.id));
  if (!recent.length) return null;
  return (
    <section className="docs-section">
      <h2 className="docs-section-title">Recently opened</h2>
      <div className="docs-grid">
        {recent.map(doc => (
          <RecentCard key={doc.id} doc={doc} />
        ))}
      </div>
    </section>
  );
}

function useDocsData() {
  const [docs, setDocs] = React.useState<DocSummary[]>([]);
  const [recent, setRecent] = React.useState<DocSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const refresh = React.useCallback(async () => {
    try {
      const [next, visits] = await Promise.all([
        loadDocs(),
        loadRecent().catch(() => ({ docs: [] as DocSummary[] })),
      ]);
      setDocs(next.docs);
      setRecent(visits.docs);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not load boards",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => {
    let active = true;
    void Promise.all([
      loadDocs(),
      loadRecent().catch(() => ({ docs: [] as DocSummary[] })),
    ])
      .then(([next, visits]) => {
        if (!active) return;
        setDocs(next.docs);
        setRecent(visits.docs);
      })
      .catch(reason => {
        if (active) {
          setError(
            reason instanceof Error ? reason.message : "Could not load boards",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return { docs, recent, loading, error, setError, refresh };
}

function useSession() {
  const [session, setSession] = React.useState<Session>({ user: null });
  React.useEffect(() => {
    let active = true;
    void loadSession()
      .then(next => {
        if (active) setSession(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return session;
}

function useAuthGate() {
  const [checked, setChecked] = React.useState(false);
  React.useEffect(() => {
    void loadSession()
      .then(next => {
        if (next.user) setChecked(true);
        else window.location.replace("/login");
      })
      .catch(() => window.location.replace("/login"));
  }, []);
  return checked;
}

const createDoc = async (setError: (value: string) => void) => {
  setError("");
  try {
    const response = await fetch("/api/docs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!response.ok) throw new Error("Could not create a board");
    const data = (await response.json()) as { doc: DocSummary };
    window.location.assign(`/board/${data.doc.id}`);
  } catch (reason) {
    setError(
      reason instanceof Error ? reason.message : "Could not create a board",
    );
  }
};

const duplicateDoc = async (
  doc: DocSummary,
  setError: (value: string) => void,
) => {
  setError("");
  const response = await fetch(`/api/docs/${doc.id}/duplicate`, {
    method: "POST",
  });
  if (!response.ok) {
    setError("Could not duplicate that board");
    return null;
  }
  const data = (await response.json()) as { doc: DocSummary };
  return data.doc.id;
};

function useDocActions({
  setError,
  refresh,
  setEditingId,
  draft,
}: {
  setError: (value: string) => void;
  refresh: () => Promise<void>;
  setEditingId: (value: string | null) => void;
  draft: string;
}) {
  const create = () => createDoc(setError);

  const saveRename = async (doc: DocSummary) => {
    if (!draft.trim()) return;
    const response = await fetch(`/api/docs/${doc.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: draft.trim() }),
    });
    if (!response.ok) {
      setError("Could not rename that board");
      return;
    }
    setEditingId(null);
    await refresh();
  };

  const duplicate = async (doc: DocSummary) => {
    const id = await duplicateDoc(doc, setError);
    if (id) window.location.assign(`/board/${id}`);
  };

  const remove = async (doc: DocSummary) => {
    if (!window.confirm(`Delete “${doc.title}”?`)) return;
    const response = await fetch(`/api/docs/${doc.id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Could not delete that board");
      return;
    }
    await refresh();
  };

  return { create, saveRename, duplicate, remove };
}

function EmptyState() {
  return (
    <div className="docs-empty-state">
      <h2>No boards yet</h2>
      <p>Create one with +.</p>
    </div>
  );
}

function DocsGrid({
  docs,
  editingId,
  draft,
  setDraft,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onDuplicate,
  onDelete,
}: {
  docs: DocSummary[];
  editingId: string | null;
  draft: string;
  setDraft: (value: string) => void;
  onStartRename: (doc: DocSummary) => void;
  onCancelRename: () => void;
  onSaveRename: (doc: DocSummary) => void;
  onDuplicate: (doc: DocSummary) => void;
  onDelete: (doc: DocSummary) => void;
}) {
  return (
    <div className="docs-grid">
      {docs.map(doc => (
        <DocCard
          key={doc.id}
          doc={doc}
          editing={editingId === doc.id}
          draft={draft}
          setDraft={setDraft}
          onStartRename={() => onStartRename(doc)}
          onCancelRename={onCancelRename}
          onSaveRename={() => onSaveRename(doc)}
          onDuplicate={() => onDuplicate(doc)}
          onDelete={() => onDelete(doc)}
        />
      ))}
    </div>
  );
}

const filterDocs = (docs: DocSummary[], query: string) => {
  const needle = query.trim().toLowerCase();
  return needle
    ? docs.filter(doc => doc.title.toLowerCase().includes(needle))
    : docs;
};

function DocsSearch({
  query,
  setQuery,
}: {
  query: string;
  setQuery: (value: string) => void;
}) {
  return (
    <label className="docs-search">
      <span className="docs-search-label">Search boards</span>
      <input
        type="search"
        value={query}
        onChange={event => setQuery(event.target.value)}
        placeholder="Search boards"
        aria-label="Search boards"
      />
    </label>
  );
}

function DocsLibraryStatus({
  loading,
  error,
  hasAny,
  hasMatches,
  query,
}: {
  loading: boolean;
  error: string;
  hasAny: boolean;
  hasMatches: boolean;
  query: string;
}) {
  if (error) return <p className="docs-error">{error}</p>;
  if (loading) return <p className="docs-empty">Loading boards…</p>;
  if (!hasAny) return <EmptyState />;
  if (!hasMatches) {
    return <p className="docs-empty">No boards match “{query.trim()}”.</p>;
  }
  return null;
}

function DocsLibraryResults({
  filtered,
  filteredRecent,
  editingId,
  draft,
  setDraft,
  setEditingId,
  onSaveRename,
  onDuplicate,
  onDelete,
}: {
  filtered: DocSummary[];
  filteredRecent: DocSummary[];
  editingId: string | null;
  draft: string;
  setDraft: (value: string) => void;
  setEditingId: (value: string | null) => void;
  onSaveRename: (doc: DocSummary) => void;
  onDuplicate: (doc: DocSummary) => void;
  onDelete: (doc: DocSummary) => void;
}) {
  return (
    <>
      <DocsGrid
        docs={filtered}
        editingId={editingId}
        draft={draft}
        setDraft={setDraft}
        onStartRename={doc => {
          setEditingId(doc.id);
          setDraft(doc.title);
        }}
        onCancelRename={() => setEditingId(null)}
        onSaveRename={onSaveRename}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />
      <RecentSection docs={filteredRecent} own={filtered} />
    </>
  );
}

type IDocsLibraryProps = {
  docs: DocSummary[];
  recent: DocSummary[];
  loading: boolean;
  error: string;
  editingId: string | null;
  draft: string;
  setDraft: (value: string) => void;
  setEditingId: (value: string | null) => void;
  onSaveRename: (doc: DocSummary) => void;
  onDuplicate: (doc: DocSummary) => void;
  onDelete: (doc: DocSummary) => void;
};

function DocsLibrary({
  docs,
  recent,
  loading,
  error,
  editingId,
  draft,
  setDraft,
  setEditingId,
  onSaveRename,
  onDuplicate,
  onDelete,
}: IDocsLibraryProps) {
  const [query, setQuery] = React.useState("");
  const filtered = filterDocs(docs, query);
  const filteredRecent = filterDocs(recent, query);
  return (
    <>
      <DocsSearch query={query} setQuery={setQuery} />
      <DocsLibraryStatus
        loading={loading}
        error={error}
        hasAny={Boolean(docs.length || recent.length)}
        hasMatches={Boolean(filtered.length || filteredRecent.length)}
        query={query}
      />
      <DocsLibraryResults
        filtered={filtered}
        filteredRecent={filteredRecent}
        editingId={editingId}
        draft={draft}
        setDraft={setDraft}
        setEditingId={setEditingId}
        onSaveRename={onSaveRename}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />
    </>
  );
}

export function DocsPage() {
  const { docs, recent, loading, error, setError, refresh } = useDocsData();
  const session = useSession();
  const { theme, toggle } = useBoardTheme();
  const gateChecked = useAuthGate();
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");

  const { create, saveRename, duplicate, remove } = useDocActions({
    setError,
    refresh,
    setEditingId,
    draft,
  });

  if (!gateChecked || !session.user) {
    return <p className="docs-empty">Signing in…</p>;
  }

  return (
    <main className="docs-page" data-theme={theme}>
      <DocsToolbar
        user={session.user}
        theme={theme}
        onToggleTheme={toggle}
        onCreate={() => void create()}
      />
      <DocsLibrary
        docs={docs}
        recent={recent}
        loading={loading}
        error={error}
        editingId={editingId}
        draft={draft}
        setDraft={setDraft}
        setEditingId={setEditingId}
        onSaveRename={doc => void saveRename(doc)}
        onDuplicate={doc => void duplicate(doc)}
        onDelete={doc => void remove(doc)}
      />
    </main>
  );
}
