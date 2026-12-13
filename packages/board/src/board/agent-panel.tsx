import * as React from "react";
import type { IAgentAction } from "@uikit/protocol";
import { mergeAgentEvents } from "./agent-turns";
import {
  eventsForDoc,
  isAgentRunning,
  latestRunStartedAt,
  mergeLiveEvents,
  type IEventBuffer,
} from "./agent-events";
import { latestSuggestionChips } from "./suggestion-chips";
import { timeoutSignal } from "./abort";
import { useEscapeClose } from "./escape-close";
import { askAgent, loadHistory, markApplied, readError } from "./agent/api";
import type { AgentAttachment, AgentEvent, AgentMessage } from "./agent/types";
import { AgentComposer } from "./agent/composer";
import { AgentHeader, useCompact } from "./agent/header";
import { FALLBACK_SUGGESTIONS, SuggestionBar } from "./agent/proposals";
import { AgentMessageList, useAutoScroll } from "./agent/messages";
import "./agent-panel.css";

function appliedIds(messages: AgentMessage[]) {
  return new Set(
    messages.filter(message => message.applied).map(message => message.id),
  );
}

function applyPending(
  messages: AgentMessage[],
  docId: string,
  onApply: (actions: IAgentAction[]) => void,
) {
  for (const message of messages) {
    if (
      message.role === "assistant" &&
      message.actions.length &&
      !message.applied
    ) {
      onApply(message.actions);
      void markApplied(docId, message.id);
    }
  }
}

function messageOf(reason: unknown, fallback: string) {
  return reason instanceof Error ? reason.message : fallback;
}

function useStick() {
  const stick = React.useRef(true);
  return { stick, setStick: (value: boolean) => (stick.current = value) };
}

const scrollToBottom = (ref: React.RefObject<HTMLDivElement | null>) =>
  requestAnimationFrame(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  });

function useLatest<T>(value: T) {
  const ref = React.useRef(value);
  React.useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

function useInitialHistory(
  docId: string | undefined,
  open: boolean,
  onApply: (actions: IAgentAction[]) => void,
) {
  const [messages, setMessages] = React.useState<AgentMessage[]>([]);
  const [error, setError] = React.useState("");
  const [cursor, setCursor] = React.useState<number | null>(null);
  const [events, setEvents] = React.useState<AgentEvent[]>([]);
  const [applied, setApplied] = React.useState<Set<string>>(new Set());
  const [loadedDoc, setLoadedDoc] = React.useState<string | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const { stick, setStick } = useStick();
  const applyRef = useLatest(onApply);
  React.useEffect(() => {
    if (!open || !docId) return;
    let active = true;
    void loadHistory(docId)
      .then(data => {
        setMessages(data.messages);
        setError("");
        setEvents(data.events ?? []);
        setCursor(data.nextCursor ?? null);
        setApplied(appliedIds(data.messages));
        applyPending(data.messages, docId, applyRef.current);
        scrollToBottom(listRef);
      })
      .catch(
        reason => active && setError(messageOf(reason, "Could not load agent")),
      )
      .finally(() => active && setLoadedDoc(docId));
    return () => {
      active = false;
    };
  }, [open, docId, applyRef]);
  return {
    messages,
    setMessages,
    error,
    setError,
    cursor,
    setCursor,
    events,
    listRef,
    stick,
    setStick,
    applied,
    loading: Boolean(open && docId) && loadedDoc !== docId,
  };
}

type InitialHistory = ReturnType<typeof useInitialHistory>;

function restoreOlderScroll(
  list: HTMLDivElement | null,
  previousHeight?: number,
) {
  requestAnimationFrame(() => {
    if (list) list.scrollTop += list.scrollHeight - (previousHeight ?? 0);
  });
}

function useOlderHistory(docId: string | undefined, history: InitialHistory) {
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const loadingRef = React.useRef(false);
  const loadOlder = async () => {
    if (!docId) return;
    const cursor = history.cursor;
    if (!cursor || loadingRef.current) return;
    loadingRef.current = true;
    setLoadingOlder(true);
    const list = history.listRef.current;
    const height = list?.scrollHeight;
    try {
      const data = await loadHistory(docId, cursor);
      history.setMessages(current => [...data.messages, ...current]);
      history.setCursor(data.nextCursor as number | null);
      restoreOlderScroll(list, height);
    } catch (reason) {
      history.setError(
        reason instanceof Error ? reason.message : "Could not load older",
      );
    } finally {
      loadingRef.current = false;
      setLoadingOlder(false);
    }
  };
  return { loadOlder, loadingOlder, hasMore: Boolean(history.cursor) };
}

function useAgentHistory(
  docId: string | undefined,
  open: boolean,
  onApply: (actions: IAgentAction[]) => void,
) {
  const history = useInitialHistory(docId, open, onApply);
  const older = useOlderHistory(docId, history);
  const liveEvents = useAgentEvents(docId, open);
  const events = React.useMemo(
    () => mergeAgentEvents(history.events, liveEvents),
    [history.events, liveEvents],
  );
  return { ...history, ...older, events, docId };
}

const agentSocketUrl = (docId: string) => {
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.host}/api/docs/${encodeURIComponent(docId)}/agent/socket`;
};

function useEventBuffer(docId: string | undefined) {
  const [state, setState] = React.useState<IEventBuffer>({ events: [] });
  const append = React.useCallback(
    (incoming: AgentEvent[]) => {
      setState(current => mergeLiveEvents(current, docId ?? "", incoming));
    },
    [docId],
  );
  return { events: eventsForDoc(state, docId), append };
}

function useAgentEvents(docId: string | undefined, open: boolean) {
  const { events, append } = useEventBuffer(docId);
  const lastSeq = React.useRef(0);
  React.useEffect(() => {
    if (!open || !docId) return;
    lastSeq.current = 0;
    let active = true;
    let socket: WebSocket | null = null;
    let retryTimer: number | null = null;
    let retry = 0;
    const connect = () => {
      if (!active) return;
      socket = new WebSocket(agentSocketUrl(docId));
      socket.addEventListener("open", () => {
        retry = 0;
        socket?.send(JSON.stringify({ after: lastSeq.current }));
      });
      socket.addEventListener("message", event => {
        try {
          const data = JSON.parse(String(event.data)) as {
            type?: string;
            event?: AgentEvent;
          };
          if (data.type === "event" && data.event) {
            const fresh = [data.event].filter(
              item => item.seq > lastSeq.current,
            );
            if (!fresh.length) return;
            lastSeq.current = fresh[0]!.seq;
            append(fresh);
          }
        } catch {
          // Ignore malformed socket frames.
        }
      });
      socket.addEventListener("close", () => {
        if (!active) return;
        retry = Math.min(retry + 1, 5);
        retryTimer = window.setTimeout(connect, 500 * 2 ** retry);
      });
    };
    connect();
    return () => {
      active = false;
      socket?.close();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [open, docId, append]);
  return events;
}

async function abortAgent(docId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/abort`,
    { method: "POST", signal: timeoutSignal(10_000) },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not stop agent"));
  }
}

async function steerAgent(docId: string, message: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/steer`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
      signal: timeoutSignal(10_000),
    },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not steer agent"));
  }
}

function useAgentControls(
  docId: string | undefined,
  busy: boolean,
  setMessages: React.Dispatch<React.SetStateAction<AgentMessage[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const stopping = React.useRef(false);
  const stop = async () => {
    if (!docId || !busy || stopping.current) return;
    stopping.current = true;
    setError("");
    try {
      await abortAgent(docId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not stop agent",
      );
    } finally {
      stopping.current = false;
    }
  };

  const steering = React.useRef(false);
  const steer = async (text: string) => {
    if (!docId || !text.trim() || !busy || steering.current) return;
    steering.current = true;
    const message = text.trim();
    setMessages(current => [
      ...current,
      {
        id: crypto.randomUUID(),
        role: "user",
        text: message,
        actions: [],
        createdAt: Date.now(),
      },
    ]);
    try {
      await steerAgent(docId, message);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not steer agent",
      );
    } finally {
      steering.current = false;
    }
  };

  return { stop, steer };
}

function useAgentChat(
  docId: string | undefined,
  context: string,
  setMessages: React.Dispatch<React.SetStateAction<AgentMessage[]>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
  onApply: (actions: IAgentAction[]) => void,
) {
  const [busy, setBusy] = React.useState(false);
  const [startedAt, setStartedAt] = React.useState(0);
  const [applied, setApplied] = React.useState<Set<string>>(new Set());
  const sending = React.useRef(false);

  const send = async (text: string, attachments: AgentAttachment[] = []) => {
    if (!docId || sending.current) return;
    if (!text.trim() && !attachments.length) return;
    sending.current = true;
    setBusy(true);
    setStartedAt(Date.now());
    setError("");
    const user: AgentMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: text.trim(),
      actions: [],
      attachments,
      createdAt: Date.now(),
    };
    setMessages(current => [...current, user]);
    try {
      const reply = await askAgent(docId, text.trim(), context, attachments);
      setMessages(current => [...current, reply]);
      onApply(reply.actions);
      setApplied(current => new Set(current).add(reply.id));
      void markApplied(docId, reply.id);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Agent request failed",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return { busy, startedAt, applied, setApplied, send };
}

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

export { AgentIcon } from "./agent/proposals";
