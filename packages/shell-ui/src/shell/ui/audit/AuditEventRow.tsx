import * as React from "react";
import type { IAuditEvent } from "@uikit/shell-api/contracts";
import { ChevronRightIcon, HistoryIcon } from "lucide-react";
import { auditLabel } from "../../engine/audit";

const timeText = (timestamp: number) => {
  try {
    return new Date(timestamp).toLocaleString();
  } catch {
    return "";
  }
};

const actorText = (event: IAuditEvent) => {
  if (!event.actorUserId) return "System";
  return event.actorName || event.actorEmail || "Unknown user";
};

function AuditEventDetails({
  event,
  title,
  actor,
  expanded,
  onOpenThread,
}: {
  event: IAuditEvent;
  title: string;
  actor: string;
  expanded: boolean;
  onOpenThread: (threadId: string) => void;
}) {
  return (
    <div className="shell-audit-main">
      <div className="shell-audit-top">
        <strong>{title}</strong>
        <time dateTime={new Date(event.createdAt).toISOString()}>
          {timeText(event.createdAt)}
        </time>
      </div>
      <div className="shell-audit-meta">
        <span title={event.actorEmail ?? undefined}>{actor}</span>
        {event.threadId ? (
          <button
            type="button"
            className="shell-audit-link"
            onClick={() => onOpenThread(event.threadId!)}
          >
            {event.threadTitle || "Open thread"}
          </button>
        ) : null}
        <span className="shell-audit-kind">{event.kind}</span>
      </div>
      {expanded ? (
        <pre className="shell-audit-json">
          {JSON.stringify(event.data, null, 2)}
        </pre>
      ) : null}
    </div>
  );
}

export function AuditEventRow({
  event,
  onOpenThread,
}: {
  event: IAuditEvent;
  onOpenThread: (threadId: string) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const title = auditLabel(event.kind);
  const actor = actorText(event);
  return (
    <article className="shell-audit-row">
      <span className="shell-audit-icon" aria-hidden="true">
        <HistoryIcon size={15} />
      </span>
      <AuditEventDetails
        event={event}
        title={title}
        actor={actor}
        expanded={expanded}
        onOpenThread={onOpenThread}
      />
      <button
        type="button"
        className="shell-audit-expand"
        aria-label={expanded ? "Hide details" : "Show details"}
        aria-expanded={expanded}
        onClick={() => setExpanded(current => !current)}
      >
        <ChevronRightIcon
          size={14}
          className={expanded ? "shell-audit-chevron-open" : undefined}
          aria-hidden="true"
        />
      </button>
    </article>
  );
}
