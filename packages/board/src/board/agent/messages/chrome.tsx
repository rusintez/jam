import * as React from "react";
import type { AgentEvent, AgentMessage } from "../types";

function LoadOlder({
  loading,
  onLoad,
}: {
  loading: boolean;
  onLoad: () => void;
}) {
  return (
    <button
      type="button"
      className="board-agent-load-older"
      disabled={loading}
      onClick={onLoad}
    >
      {loading ? "Loading earlier…" : "Load earlier messages"}
    </button>
  );
}

function EmptyMessages() {
  return (
    <div className="board-agent-empty">
      <p>Ask about the board or describe a change.</p>
      <span>“Group these ideas into a plan.”</span>
    </div>
  );
}

export function MessageListHeader({
  empty,
  loading,
  hasMore,
  loadingOlder,
  onLoadOlder,
}: {
  empty: boolean;
  loading: boolean;
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
}) {
  return (
    <>
      {loading ? (
        <div className="board-agent-empty" role="status">
          <p>Loading conversation…</p>
        </div>
      ) : empty ? (
        <EmptyMessages />
      ) : null}
      {hasMore ? (
        <LoadOlder loading={loadingOlder} onLoad={onLoadOlder} />
      ) : null}
    </>
  );
}

export const handleListScroll = (
  event: React.UIEvent<HTMLDivElement>,
  hasMore: boolean,
  loadingOlder: boolean,
  onLoadOlder: () => void,
  onStick: (value: boolean) => void,
) => {
  const element = event.currentTarget;
  onStick(element.scrollHeight - element.scrollTop - element.clientHeight < 40);
  if (element.scrollTop < 60 && hasMore && !loadingOlder) onLoadOlder();
};

export function useAutoScroll(
  listRef: React.RefObject<HTMLDivElement | null>,
  stick: React.RefObject<boolean>,
  events: AgentEvent[],
  messages: AgentMessage[],
  stream?: { text?: string },
) {
  React.useEffect(() => {
    const element = listRef.current;
    if (!element || !stick.current) return;
    element.scrollTop = element.scrollHeight;
    // refs are stable; the event list is the real trigger.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [events, messages, stream, listRef, stick]);
}
