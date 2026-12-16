import type { AssistantMessageEvent } from "@earendil-works/pi-ai";
import {
  flushMessage,
  setToolPart,
  upsertPart,
  type ITurnState,
} from "./turn-state";

export type IRoundState = {
  thought?: number;
  text?: number;
};

const handleThoughtStart = (state: ITurnState, round: IRoundState) => {
  round.thought = upsertPart(
    state,
    round.thought,
    () => ({ type: "thought", text: "", status: "streaming" }),
    part => (part.type === "thought" ? { ...part, status: "streaming" } : part),
  );
};

const handleThoughtDelta = (
  state: ITurnState,
  round: IRoundState,
  delta: string,
) => {
  round.thought = upsertPart(
    state,
    round.thought,
    () => ({ type: "thought", text: delta, status: "streaming" }),
    part =>
      part.type === "thought"
        ? { ...part, text: part.text + delta, status: "streaming" }
        : part,
  );
  flushMessage(state);
};

const handleThoughtEnd = (
  state: ITurnState,
  round: IRoundState,
  text: string,
) => {
  round.thought = upsertPart(
    state,
    round.thought,
    () => ({ type: "thought", text, status: "done" }),
    part => (part.type === "thought" ? { ...part, status: "done" } : part),
  );
  flushMessage(state);
};

const handleTextDelta = (
  state: ITurnState,
  round: IRoundState,
  delta: string,
) => {
  round.text = upsertPart(
    state,
    round.text,
    () => ({ type: "markdown", markdown: delta }),
    part =>
      part.type === "markdown"
        ? { ...part, markdown: part.markdown + delta }
        : part,
  );
  flushMessage(state);
};

const handleToolCallEnd = (
  state: ITurnState,
  toolCall: Extract<
    AssistantMessageEvent,
    { type: "toolcall_end" }
  >["toolCall"],
) => {
  const input = JSON.stringify(toolCall.arguments ?? {}, null, 2);
  setToolPart(
    state,
    toolCall.id,
    { name: toolCall.name, status: "running", input },
    () => ({
      type: "tool",
      callId: toolCall.id,
      name: toolCall.name,
      status: "running",
      input,
    }),
  );
  flushMessage(state);
};

export const handleStreamEvent = (
  state: ITurnState,
  event: AssistantMessageEvent,
  round: IRoundState,
) => {
  if (event.type === "thinking_start") {
    handleThoughtStart(state, round);
    return;
  }
  if (event.type === "thinking_delta") {
    handleThoughtDelta(state, round, event.delta);
    return;
  }
  if (event.type === "thinking_end") {
    handleThoughtEnd(state, round, event.content);
    return;
  }
  if (event.type === "text_delta") {
    handleTextDelta(state, round, event.delta);
    return;
  }
  if (event.type === "toolcall_end") {
    handleToolCallEnd(state, event.toolCall);
  }
};
