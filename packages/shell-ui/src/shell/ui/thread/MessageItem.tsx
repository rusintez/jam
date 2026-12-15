import * as React from "react";
import type { IThreadMessage } from "@uikit/shell-api/contracts";
import { Avatar } from "../avatar";
import { BotIcon } from "../icons";
import { MessageParts } from "../../thread/MessageParts";

const roleLabel = (kind: IThreadMessage["authorKind"]) => {
  if (kind === "agent") return "AI";
  if (kind === "system") return "System";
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

export function MessageItem({
  message,
  streaming = false,
}: {
  message: IThreadMessage;
  streaming?: boolean;
}) {
  const role = roleLabel(message.authorKind);
  const isAgent = message.authorKind === "agent";
  return (
    <article
      className="shell-message"
      data-author={message.authorKind}
      data-streaming={streaming ? "" : undefined}
    >
      <div className="shell-message-avatar">
        {isAgent ? (
          <span className="shell-avatar shell-avatar--agent">{BotIcon}</span>
        ) : (
          <Avatar name={message.authorName} picture={message.authorPicture} />
        )}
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
