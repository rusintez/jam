import * as React from "react";
import { useDismiss } from "./use-dismiss";

type DocsUser = {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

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

const BellIcon = (
  <svg {...iconProps}>
    <path d="M4.5 12.5h9l-1-1.6V7a3.5 3.5 0 0 0-7 0v3.9l-1 1.6Z" />
    <path d="M7.4 14.2a1.7 1.7 0 0 0 3.2 0" />
  </svg>
);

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

export const updatedLabel = (timestamp: number) => {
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

export const displayName = (user: DocsUser) =>
  (user.name?.trim() || user.email.split("@")[0] || "You").trim();

export const initials = (user: DocsUser) => {
  const parts = displayName(user).split(/\s+/).filter(Boolean);
  return (
    parts.length > 1
      ? `${parts[0][0]}${parts[1][0]}`
      : (parts[0] ?? "You").slice(0, 2)
  )
    .toUpperCase()
    .slice(0, 2);
};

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

export function Notifications() {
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
