import * as React from "react";
import {
  AGENT_AUTHOR_NAME,
  type ISystemPart,
  type IThreadMessage,
} from "@uikit/shell-api/contracts";
import { CalendarClockIcon, InfoIcon } from "lucide-react";
import {
  Message,
  MessageContent,
  type IMessageRole,
} from "@/components/ai-elements/message";
import { Avatar } from "../avatar";
import { MessageParts } from "../../thread/MessageParts";
import { isSystemNotice } from "../../engine/messages";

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
        <InfoIcon size={14} />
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

const roleOf = (message: IThreadMessage): IMessageRole =>
  message.authorKind === "user"
    ? "user"
    : message.authorKind === "system"
      ? "system"
      : "assistant";

function MessageBody({ message }: { message: IThreadMessage }) {
  return (
    <Message className="shell-message-ai" from={roleOf(message)}>
      <MessageContent className="shell-message-content">
        <MessageParts
          parts={message.parts}
          markdownText={message.authorKind === "user"}
        />
      </MessageContent>
    </Message>
  );
}

function MessageMeta({ message }: { message: IThreadMessage }) {
  const authorName =
    message.authorKind === "agent" ? AGENT_AUTHOR_NAME : message.authorName;
  return (
    <div className="shell-message-meta">
      <Avatar
        name={authorName}
        picture={message.authorPicture}
        agent={message.authorKind === "agent"}
        small
      />
      <strong>{authorName}</strong>
      {message.authorKind === "system" ? (
        <span className="shell-message-tag">
          <CalendarClockIcon size={14} aria-hidden="true" />
          Scheduled
        </span>
      ) : null}
      <time dateTime={new Date(message.createdAt).toISOString()}>
        {timeText(message.createdAt)}
      </time>
    </div>
  );
}

function MessageItemRow({ message }: { message: IThreadMessage }) {
  if (isSystemNotice(message)) return <SystemNotice message={message} />;
  return (
    <article className="shell-message" data-author={message.authorKind}>
      <div className="shell-message-body">
        <MessageMeta message={message} />
        <MessageBody message={message} />
      </div>
    </article>
  );
}

export const MessageItem = React.memo(MessageItemRow);
