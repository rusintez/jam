import * as React from "react";
import {
  eventsForDoc,
  mergeLiveEvents,
  type IEventBuffer,
} from "../agent-events";
import type { AgentEvent } from "./types";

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

export function useAgentEvents(docId: string | undefined, open: boolean) {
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
