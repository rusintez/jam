import * as React from "react";
import type { ISystemPart, IThreadMessage } from "@uikit/shell-api/contracts";
import { CalendarClockIcon, InfoIcon } from "lucide-react";
import { Avatar } from "../avatar";
import { MessageParts } from "../../thread/MessageParts";
import { isSystemNotice } from "../../engine/messages";

const roleLabel = (kind: IThreadMessage["authorKind"]) => {
  if (kind === "agent") return "AI";
  if (kind === "system") return "Scheduled";
  if (kind === "imported") return "Imported";
  return null;
};

const timeText = (timestamp: number) => {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
};

const systemPartsOf = (message: IThreadMessage) =>
  message.parts.filter((part): part is ISystemPart => part.type === "system");

function SystemNotice({ message }: { message: IThreadMessage }) {
  const parts = systemPartsOf(message);
  return (
    <article
      className="shell-system-notice"
      data-system-notice=""
      data-event={parts[0]?.event}
    >
      <span className="shell-system-notice-icon" aria-hidden="true">
        <InfoIcon size={12} />
      </span>
      <span className="shell-system-notice-text">
        {parts.map(part => part.text).join(" ")}
      </span>
      <time dateTime={new Date(message.createdAt).toISOString()}>
        {timeText(message.createdAt)}
      </time>
    </article>
  );
}

function ScheduledMessage({ message }: { message: IThreadMessage }) {
  return (
    <article
      className="shell-message shell-message-scheduled"
      data-author="system"
    >
      <div className="shell-message-avatar">
        <span className="shell-scheduled-glyph" aria-hidden="true">
          <CalendarClockIcon size={15} />
        </span>
      </div>
      <div className="shell-message-body">
        <div className="shell-message-meta">
          <strong>{message.authorName}</strong>
          <span className="shell-pill">Scheduled</span>
          <time dateTime={new Date(message.createdAt).toISOString()}>
            {timeText(message.createdAt)}
          </time>
        </div>
        <MessageParts parts={message.parts} />
      </div>
    </article>
  );
}

function MessageItemRow({ message }: { message: IThreadMessage }) {
  const role = roleLabel(message.authorKind);
  const isAgent = message.authorKind === "agent";
  if (isSystemNotice(message)) return <SystemNotice message={message} />;
  if (message.authorKind === "system") {
    return <ScheduledMessage message={message} />;
  }
  return (
    <article className="shell-message" data-author={message.authorKind}>
      <div className="shell-message-avatar">
        <Avatar
          name={message.authorName}
          picture={message.authorPicture}
          agent={isAgent}
        />
      </div>
      <div className="shell-message-body">
        <div className="shell-message-meta">
          <strong>{message.authorName}</strong>
          {role ? <span className="shell-pill">{role}</span> : null}
          <time dateTime={new Date(message.createdAt).toISOString()}>
            {timeText(message.createdAt)}
          </time>
        </div>
        <MessageParts parts={message.parts} />
      </div>
    </article>
  );
}

export const MessageItem = React.memo(MessageItemRow);
