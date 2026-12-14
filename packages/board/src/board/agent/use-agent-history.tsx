import * as React from "react";
import type { IAgentAction } from "@uikit/protocol";
import { mergeAgentEvents } from "../agent-turns";
import { loadHistory, markApplied } from "./api";
import type { AgentEvent, AgentMessage } from "./types";
import { useAgentEvents } from "./use-agent-events";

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

export function useInitialHistory(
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

export function useOlderHistory(
  docId: string | undefined,
  history: InitialHistory,
) {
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

export function useAgentHistory(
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
