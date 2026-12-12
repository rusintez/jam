import type { IAgentEvent } from "./agent-turns";

export type IEventBuffer = {
  docId?: string;
  events: IAgentEvent[];
};

export function mergeLiveEvents(
  current: IEventBuffer,
  docId: string,
  incoming: IAgentEvent[],
) {
  const base = current.docId === docId ? current.events : [];
  const seen = new Set(base.map(event => event.seq));
  const fresh = incoming.filter(event => {
    if (seen.has(event.seq)) return false;
    seen.add(event.seq);
    return true;
  });
  return {
    docId,
    events: [...base, ...fresh].slice(-250),
  };
}

const EMPTY_EVENTS: IAgentEvent[] = [];

export const eventsForDoc = (state: IEventBuffer, docId: string | undefined) =>
  state.docId === docId ? state.events : EMPTY_EVENTS;

export const isAgentRunning = (events: IAgentEvent[]) => {
  const run = [...events].toReversed().find(event => event.kind === "run");
  return (run?.data as { status?: string } | undefined)?.status === "running";
};

export const latestRunStartedAt = (events: IAgentEvent[]) => {
  const run = [...events].toReversed().find(event => event.kind === "run");
  return run?.createdAt ?? 0;
};
