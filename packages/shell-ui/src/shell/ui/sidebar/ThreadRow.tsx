import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { LockIcon } from "lucide-react";
import { avatarOverflow } from "../../engine/threads";
import { Avatar } from "../avatar";

function ThreadAvatars({
  collaborators,
}: {
  collaborators: IThreadSummary["collaborators"];
}) {
  const { visible, overflow } = avatarOverflow(collaborators, 2);
  return (
    <span className="shell-thread-row-avatars">
      {visible.map(person => (
        <Avatar
          key={person.userId}
          name={person.name}
          picture={person.picture}
          small
        />
      ))}
      {overflow > 0 ? (
        <span className="shell-avatar shell-avatar--small shell-avatar--overflow">
          +{overflow}
        </span>
      ) : null}
    </span>
  );
}

export function ThreadRow({
  thread,
  active,
  onOpen,
}: {
  thread: IThreadSummary;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <Button
      className="shell-thread-row"
      aria-current={active ? "page" : undefined}
      data-variant={active ? "solid" : undefined}
      onClick={onOpen}
    >
      <span className="shell-thread-row-top">
        <span className="shell-thread-row-title">{thread.title}</span>
        {thread.readOnly ? (
          <span className="shell-readonly-mark" title="Read-only thread">
            <LockIcon size={12} aria-hidden="true" />
          </span>
        ) : null}
      </span>
      <span className="shell-thread-row-bottom">
        <ThreadAvatars collaborators={thread.collaborators} />
        {thread.lastAuthorName ? (
          <span className="shell-thread-row-author">
            {thread.lastAuthorName}
          </span>
        ) : null}
      </span>
    </Button>
  );
}
