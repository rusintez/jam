import * as React from "react";
import { groupAgentTurns, type IAgentTurn } from "../../agent-turns";
import { TraceActivity } from "../trace";
import { AttachmentChips } from "../attachments";
import { Proposals } from "../proposals";
import type { AgentEvent, AgentMessage } from "../types";
import { CopyMessageButton, LinkedText } from "./text";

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

export function MessageItems({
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
