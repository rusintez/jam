import * as React from "react";
import type { CommentThread } from "./types";

export function CommentPins({
  threads,
  selectedId,
  onSelect,
}: {
  threads: CommentThread[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      {threads.map(thread => (
        <button
          key={thread.id}
          type="button"
          className="board-comment-pin"
          data-selected={selectedId === thread.id ? "" : undefined}
          data-unread={thread.unread ? "" : undefined}
          style={{ left: thread.x, top: thread.y }}
          aria-label={`${thread.messages.length} ${
            thread.messages.length === 1 ? "comment" : "comments"
          }`}
          title={thread.messages[0]?.body}
          onPointerDown={event => {
            event.preventDefault();
            event.stopPropagation();
            onSelect(thread.id);
          }}
        >
          <span>{thread.messages.length}</span>
        </button>
      ))}
    </>
  );
}
