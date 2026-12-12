export type IAgentEvent = {
  seq: number;
  kind: string;
  data: unknown;
  createdAt: number;
};

export type ITurnMessage = {
  id: string;
  role: "user" | "assistant";
  createdAt: number;
};

export type IAgentTurn<T extends ITurnMessage> = {
  user?: T;
  assistant?: T;
  events: IAgentEvent[];
};

export function mergeAgentEvents(
  ...groups: readonly (readonly IAgentEvent[])[]
) {
  const bySeq = new Map<number, IAgentEvent>();
  for (const group of groups) {
    for (const event of group) bySeq.set(event.seq, event);
  }
  return [...bySeq.values()].toSorted((a, b) => a.seq - b.seq);
}

const eventTurn = <T extends ITurnMessage>(
  turns: IAgentTurn<T>[],
  event: IAgentEvent,
) => {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    if (!turn) continue;
    if (!turn.user || turn.user.createdAt <= event.createdAt) return turn;
  }
  return turns[0];
};

export function groupAgentTurns<T extends ITurnMessage>(
  messages: readonly T[],
  events: readonly IAgentEvent[],
) {
  const turns: IAgentTurn<T>[] = [];
  for (const message of [...messages].toSorted(
    (a, b) => a.createdAt - b.createdAt,
  )) {
    const last = turns[turns.length - 1];
    if (message.role === "user" || !last || last.assistant) {
      turns.push(
        message.role === "user"
          ? { user: message, events: [] }
          : { assistant: message, events: [] },
      );
    } else {
      last.assistant = message;
    }
  }
  for (const event of [...events].toSorted((a, b) => a.seq - b.seq)) {
    eventTurn(turns, event)?.events.push(event);
  }
  return turns;
}
