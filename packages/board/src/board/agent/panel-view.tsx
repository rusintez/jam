import * as React from "react";
import type { IAgentAction } from "@uikit/protocol";
import { isAgentRunning, latestRunStartedAt } from "../agent-events";
import { useEscapeClose } from "../escape-close";
import { latestSuggestionChips } from "../suggestion-chips";
import { AgentComposer } from "./composer";
import { AgentHeader, useCompact } from "./header";
import { AgentMessageList } from "./messages/list";
import { useAutoScroll } from "./messages/chrome";
import { FALLBACK_SUGGESTIONS, SuggestionBar } from "./proposals";
import type { AgentEvent } from "./types";
import { useAgentChat, useAgentControls } from "./use-agent-chat";
import { useAgentHistory } from "./use-agent-history";

function AgentPanelFooter({
  history,
  events,
  chat,
  controls,
  busy,
  onRetry,
}: {
  history: ReturnType<typeof useAgentHistory>;
  events: AgentEvent[];
  chat: ReturnType<typeof useAgentChat>;
  controls: ReturnType<typeof useAgentControls>;
  busy: boolean;
  onRetry: () => void;
}) {
  const latest = latestSuggestionChips(history.messages, events);
  return (
    <>
      {history.error ? (
        <div className="board-agent-error" role="alert">
          <span>{history.error}</span>
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : null}
      <SuggestionBar
        suggestions={latest.length ? latest : FALLBACK_SUGGESTIONS}
        disabled={busy}
        onPick={text => void chat.send(text, [])}
      />
      <AgentComposer
        busy={busy}
        docId={history.docId}
        onSend={(text, attachments) => chat.send(text, attachments)}
        onSteer={text => controls.steer(text)}
        onError={history.setError}
      />
    </>
  );
}

const usePanelAutoScroll = (
  history: ReturnType<typeof useAgentHistory>,
  events: AgentEvent[],
  stream?: { text?: string },
) =>
  useAutoScroll(
    history.listRef,
    history.stick,
    events,
    history.messages,
    stream,
  );

const currentStream = (
  events: AgentEvent[],
  chat: { busy: boolean; startedAt: number },
) => {
  const delta = events.filter(event => event.kind === "delta").slice(-1)[0];
  return chat.busy && delta && delta.createdAt >= chat.startedAt
    ? (delta.data as { text?: string; thinking?: string })
    : undefined;
};

function AgentPanelBody({
  history,
  events,
  chat,
  controls,
  busy,
  startedAt,
  onRetry,
}: {
  history: ReturnType<typeof useAgentHistory>;
  events: AgentEvent[];
  chat: ReturnType<typeof useAgentChat>;
  controls: ReturnType<typeof useAgentControls>;
  busy: boolean;
  startedAt: number;
  onRetry: () => void;
}) {
  return (
    <>
      <AgentMessageList
        {...{
          docId: history.docId,
          messages: history.messages,
          events,
          stream: currentStream(events, { busy, startedAt }),
          busy,
          loading: history.loading,
          hasMore: history.hasMore,
          loadingOlder: history.loadingOlder,
          onLoadOlder: () => void history.loadOlder(),
          applied: chat.applied,
          listRef: history.listRef,
          onStick: history.setStick,
        }}
      />
      <AgentPanelFooter
        history={history}
        events={events}
        chat={chat}
        controls={controls}
        busy={busy}
        onRetry={onRetry}
      />
    </>
  );
}

function AgentPanelView({
  history,
  events,
  chat,
  controls,
  compacting,
  compact,
  onClose,
  onRetry,
}: {
  history: ReturnType<typeof useAgentHistory>;
  events: AgentEvent[];
  chat: ReturnType<typeof useAgentChat>;
  controls: ReturnType<typeof useAgentControls>;
  compacting: boolean;
  compact: () => Promise<void>;
  onClose: () => void;
  onRetry: () => void;
}) {
  useEscapeClose(onClose, { ignoreEditable: true });
  const busy = chat.busy || isAgentRunning(events);
  const startedAt = chat.busy ? chat.startedAt : latestRunStartedAt(events);
  const stream = currentStream(events, { busy, startedAt });
  usePanelAutoScroll(history, events, stream);
  return (
    <aside
      className="board-agent-pane"
      aria-label="Board agent"
      aria-busy={history.loading}
    >
      <AgentHeader
        onClose={onClose}
        onCompact={() => void compact()}
        compacting={compacting}
        busy={busy}
        onStop={() => void controls.stop()}
      />
      <AgentPanelBody
        history={history}
        events={events}
        chat={chat}
        controls={controls}
        busy={busy}
        startedAt={startedAt}
        onRetry={onRetry}
      />
    </aside>
  );
}

export function AgentPanel({
  open,
  docId,
  context,
  onClose,
  onApply,
  onRetry,
}: {
  open: boolean;
  docId?: string;
  context: string;
  onClose: () => void;
  onApply: (actions: IAgentAction[]) => void;
  onRetry: () => void;
}) {
  const history = useAgentHistory(docId, open, onApply);
  const chat = useAgentChat(
    docId,
    context,
    history.setMessages,
    history.setError,
    onApply,
  );
  const controls = useAgentControls(
    docId,
    chat.busy || isAgentRunning(history.events),
    history.setMessages,
    history.setError,
  );
  const { compacting, compact } = useCompact(docId, history.setError);
  React.useEffect(() => {
    const add = chat.setApplied;
    add(current => new Set([...current, ...history.applied]));
  }, [history.applied, chat.setApplied]);
  if (!open) return null;
  return (
    <AgentPanelView
      history={history}
      events={history.events}
      chat={chat}
      controls={controls}
      compacting={compacting}
      compact={compact}
      onClose={onClose}
      onRetry={onRetry}
    />
  );
}
