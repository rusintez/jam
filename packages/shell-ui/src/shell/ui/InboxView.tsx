import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import type { IInboxRow } from "@uikit/shell-api/contracts";
import { LockIcon } from "lucide-react";
import { shell } from "../shell";
import { inboxTime, inboxUnread, sortInbox } from "../engine/inbox";
import { openInboxRow } from "./inbox-actions";
import type { IShellTransport } from "../transport/types";
import { Avatar } from "./avatar";
import { useIncrementalList } from "./useIncrementalList";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const fullDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const useInboxClock = () => {
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
};

type IInboxRowProps = {
  row: IInboxRow;
  unread: boolean;
  now: number;
  onOpen: () => void;
};

function InboxRow({ row, unread, now, onOpen }: IInboxRowProps) {
  return (
    <Button
      variant="ghost"
      className="shell-inbox-row"
      data-unread={unread}
      onClick={onOpen}
    >
      {unread ? <span className="sr-only">Unread</span> : null}
      <span className="shell-inbox-row-avatar" aria-hidden="true">
        <Avatar name={row.lastAuthorName} />
      </span>
      <span className="shell-inbox-row-main">
        <span className="shell-inbox-row-top">
          <span className="shell-inbox-author">{row.lastAuthorName}</span>
          <span className="shell-inbox-thread">{row.threadTitle}</span>
          {row.readOnly ? (
            <span className="shell-readonly-mark" title="Read-only thread">
              <LockIcon size={12} aria-hidden="true" />
            </span>
          ) : null}
          <time
            dateTime={new Date(row.lastMessageAt).toISOString()}
            title={fullDate.format(row.lastMessageAt)}
          >
            {inboxTime(row.lastMessageAt, now)}
          </time>
        </span>
        <span className="shell-inbox-row-summary">{row.lastSummary}</span>
      </span>
    </Button>
  );
}

export function InboxView({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport: Pick<IShellTransport, "markInboxRead">;
}) {
  const now = useInboxClock();
  const home = state.home;
  const rows = home ? sortInbox(home.inbox) : [];
  const { visibleCount, sentinelRef } = useIncrementalList(rows.length, 16);
  if (!home) return null;
  return (
    <div className="shell-inbox-view">
      <div className="shell-inbox-list">
        {rows.length === 0 ? (
          <div className="shell-empty-state">
            <p>No replies yet.</p>
          </div>
        ) : null}
        {rows.slice(0, visibleCount).map(row => (
          <InboxRow
            key={row.threadId}
            row={row}
            unread={inboxUnread(home, row)}
            now={now}
            onOpen={() => openInboxRow(api, transport, home, row)}
          />
        ))}
        {visibleCount < rows.length ? (
          <div
            ref={sentinelRef}
            className="shell-infinite-sentinel"
            aria-hidden="true"
          />
        ) : null}
      </div>
    </div>
  );
}
