import * as React from "react";
import type { AgentEvent, AgentMessage } from "../types";
import { MessageItems } from "./items";
import { MessageListHeader, handleListScroll } from "./chrome";
import { LinkedText } from "./text";

function AgentMessageBody({
  docId,
  messages,
  events,
  stream,
  busy,
  applied,
}: {
  docId?: string;
  messages: AgentMessage[];
  events: AgentEvent[];
  stream?: { text?: string; thinking?: string };
  busy: boolean;
  applied: Set<string>;
}) {
  return (
    <>
      <MessageItems
        docId={docId}
        messages={messages}
        events={events}
        applied={applied}
        busy={busy}
      />
      {stream ? <StreamingMessage stream={stream} /> : null}
    </>
  );
}

export function AgentMessageList({
  docId,
  messages,
  events,
  stream,
  busy,
  applied,
  loading,
  hasMore,
  loadingOlder,
  onLoadOlder,
  listRef,
  onStick,
}: {
  docId?: string;
  messages: AgentMessage[];
  events: AgentEvent[];
  stream?: { text?: string; thinking?: string };
  busy: boolean;
  applied: Set<string>;
  loading: boolean;
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  listRef: React.RefObject<HTMLDivElement | null>;
  onStick: (value: boolean) => void;
}) {
  return (
    <div
      className="board-agent-messages"
      role="log"
      aria-live="polite"
      ref={listRef}
      onScroll={event =>
        handleListScroll(event, hasMore, loadingOlder, onLoadOlder, onStick)
      }
    >
      <MessageListHeader
        empty={!messages.length}
        loading={loading}
        hasMore={hasMore}
        loadingOlder={loadingOlder}
        onLoadOlder={onLoadOlder}
      />
      <AgentMessageBody
        {...{ docId, messages, events, stream, busy, applied }}
      />
    </div>
  );
}

function StreamingMessage({
  stream,
}: {
  stream: { text?: string; thinking?: string };
}) {
  return (
    <article
      className="board-agent-message board-agent-stream"
      data-role="assistant"
    >
      <LinkedText text={stream.text ?? ""} />
      {stream.thinking ? (
        <details className="board-agent-reasoning">
          <summary>Reasoning</summary>
          <p>{stream.thinking}</p>
        </details>
      ) : null}
    </article>
  );
}
