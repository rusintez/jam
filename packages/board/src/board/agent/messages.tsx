import * as React from "react";
import { splitInline } from "../chat-format";
import { groupAgentTurns, type IAgentTurn } from "../agent-turns";
import { TraceActivity } from "./trace";
import { copyText } from "../clipboard";
import { AttachmentChips } from "./attachments";
import { Proposals } from "./proposals";
import type { AgentEvent, AgentMessage } from "./types";

function inlineParts(text: string) {
  return splitInline(text).map((part, index) => {
    if (part.kind === "bold") {
      return <strong key={index}>{part.text}</strong>;
    }
    if (part.kind === "code") {
      return <code key={index}>{part.text}</code>;
    }
    if (part.kind === "link") {
      return (
        <a
          key={index}
          href={part.text}
          target="_blank"
          rel="noopener noreferrer"
        >
          {part.text}
        </a>
      );
    }
    return <React.Fragment key={index}>{part.text}</React.Fragment>;
  });
}

function LinkedText({ text }: { text: string }) {
  const readable = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[-*]\s+/gm, "• ")
    .replace(/^\d+\.\s+/gm, "• ");
  return <p>{inlineParts(readable)}</p>;
}

function CopyMessageButton({ text }: { text: string }) {
  const [state, setState] = React.useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const resetTimer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
    },
    [],
  );
  const copy = async () => {
    let ok = false;
    try {
      ok = await copyText(text);
    } catch {
      ok = false;
    }
    setState(ok ? "copied" : "failed");
    if (resetTimer.current !== null) {
      window.clearTimeout(resetTimer.current);
    }
    resetTimer.current = window.setTimeout(() => {
      resetTimer.current = null;
      setState("idle");
    }, 1_200);
  };
  const label =
    state === "copied"
      ? "Message copied"
      : state === "failed"
        ? "Copy failed"
        : "Copy message";
  return (
    <button
      type="button"
      className="board-agent-copy"
      aria-label={label}
      data-copied={state === "copied" ? "" : undefined}
      data-failed={state === "failed" ? "" : undefined}
      onClick={() => void copy()}
    >
      {state === "copied" ? "Copied" : state === "failed" ? "Failed" : "Copy"}
    </button>
  );
}

function AgentMessageItem({
  docId,
  message,
  applied,
}: {
  docId?: string;
  message: AgentMessage;
  applied: boolean;
}) {
  return (
    <article
      className="board-agent-message"
      data-role={message.role}
      key={message.id}
    >
      <LinkedText text={message.text} />
      {message.role === "assistant" && message.text ? (
        <CopyMessageButton text={message.text} />
      ) : null}
      <AttachmentChips docId={docId} attachments={message.attachments ?? []} />
      <Proposals actions={message.actions} applied={applied} />
    </article>
  );
}

function AgentTurnItem({
  docId,
  turn,
  applied,
  busy,
}: {
  docId?: string;
  turn: IAgentTurn<AgentMessage>;
  applied: Set<string>;
  busy: boolean;
}) {
  return (
    <section className="board-agent-turn">
      {turn.user ? (
        <AgentMessageItem
          docId={docId}
          message={turn.user}
          applied={applied.has(turn.user.id)}
        />
      ) : null}
      <TraceActivity events={turn.events} busy={busy && !turn.assistant} />
      {turn.assistant ? (
        <AgentMessageItem
          docId={docId}
          message={turn.assistant}
          applied={applied.has(turn.assistant.id)}
        />
      ) : null}
    </section>
  );
}

function MessageItems({
  docId,
  messages,
  events,
  applied,
  busy,
}: {
  docId?: string;
  messages: AgentMessage[];
  events: AgentEvent[];
  applied: Set<string>;
  busy: boolean;
}) {
  return groupAgentTurns(messages, events).map((turn, index) => (
    <AgentTurnItem
      key={turn.user?.id ?? turn.assistant?.id ?? `turn-${index}`}
      docId={docId}
      turn={turn}
      applied={applied}
      busy={busy}
    />
  ));
}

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

function MessageListHeader({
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

const handleListScroll = (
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
