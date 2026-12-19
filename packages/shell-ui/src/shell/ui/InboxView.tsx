import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import type { IInboxRow } from "@uikit/shell-api/contracts";
import { LockIcon } from "lucide-react";
import { shell } from "../shell";
import { sortInbox } from "../engine/inbox";
import { Avatar } from "./avatar";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const timeText = (timestamp: number) => {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
};

function InboxRow({ row, onOpen }: { row: IInboxRow; onOpen: () => void }) {
  return (
    <Button className="shell-inbox-row" onClick={onOpen}>
      <span className="shell-inbox-row-avatar">
        <Avatar name={row.lastAuthorName} />
      </span>
      <span className="shell-inbox-row-main">
        <span className="shell-inbox-row-top">
          <strong>{row.lastAuthorName}</strong>
          <span>{row.threadTitle}</span>
          {row.readOnly ? (
            <span className="shell-readonly-mark" title="Read-only thread">
              <LockIcon size={12} aria-hidden="true" />
            </span>
          ) : null}
          <time dateTime={new Date(row.lastMessageAt).toISOString()}>
            {timeText(row.lastMessageAt)}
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
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const home = state.home;
  if (!home) return null;
  const rows = sortInbox(home.inbox);
  return (
    <div className="shell-inbox-view">
      <header className="shell-page-header">
        <div>
          <p className="shell-eyebrow">{home.workspace.name}</p>
          <h1>Inbox</h1>
          <span>Most recent replies across threads you can access.</span>
        </div>
      </header>
      <div className="shell-inbox-list">
        {rows.length === 0 ? (
          <div className="shell-empty-state">
            <p>No replies yet.</p>
          </div>
        ) : null}
        {rows.map(row => (
          <InboxRow
            key={row.threadId}
            row={row}
            onOpen={() => api.openThread(row.threadId)}
          />
        ))}
      </div>
    </div>
  );
}
