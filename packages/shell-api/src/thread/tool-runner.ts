import type { Message } from "@earendil-works/pi-ai";
import type { IThreadMessage } from "../contracts";
import type { ISandboxTool } from "../sandboxes/tools";
import {
  emitProgress,
  flushMessage,
  setToolPart,
  type ITurnState,
} from "./turn-state";
import { toolResultOf } from "./context";

type IToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

const textOfResult = (result: Awaited<ReturnType<ISandboxTool["execute"]>>) =>
  result.output.map(part => part.text).join("\n");

const updateOutput = (state: ITurnState, callId: string, chunk: string) => {
  setToolPart(state, callId, {}, () => ({
    type: "tool",
    callId,
    name: "",
    status: "running",
  }));
  const index = state.parts.findIndex(
    part => part.type === "tool" && part.callId === callId,
  );
  if (index === -1) return;
  const part = state.parts[index] as Extract<
    IThreadMessage["parts"][number],
    { type: "tool" }
  >;
  state.parts[index] = { ...part, output: `${part.output ?? ""}${chunk}` };
  flushMessage(state);
};

const runKnownTool = async (
  state: ITurnState,
  tool: ISandboxTool,
  call: IToolCall,
) => {
  emitProgress(state, `Running ${call.name}…`, 55);
  try {
    const result = await tool.execute(call.arguments, {
      conversationId: state.host.thread.id,
      callId: call.id,
      signal: state.host.signal,
      output: chunk => {
        if (typeof chunk === "string") updateOutput(state, call.id, chunk);
      },
    });
    const text = textOfResult(result);
    setToolPart(
      state,
      call.id,
      { status: result.isError ? "error" : "done", output: text },
      () => ({
        type: "tool",
        callId: call.id,
        name: call.name,
        status: "running",
      }),
    );
    flushMessage(state, true);
    return { text, isError: Boolean(result.isError) };
  } catch (error) {
    const text = error instanceof Error ? error.message : "Sandbox tool failed";
    setToolPart(state, call.id, { status: "error", output: text }, () => ({
      type: "tool",
      callId: call.id,
      name: call.name,
      status: "running",
    }));
    flushMessage(state, true);
    return { text, isError: true };
  }
};

export const runToolCall = async (state: ITurnState, call: IToolCall) => {
  const tool = state.host.tools.find(item => item.name === call.name);
  const input = JSON.stringify(call.arguments ?? {}, null, 2);
  setToolPart(
    state,
    call.id,
    { name: call.name, status: "running", input },
    () => ({
      type: "tool",
      callId: call.id,
      name: call.name,
      status: "running",
      input,
    }),
  );
  flushMessage(state, true);
  if (!tool) {
    const text = `Unknown tool: ${call.name}`;
    setToolPart(state, call.id, { status: "error", output: text }, () => ({
      type: "tool",
      callId: call.id,
      name: call.name,
      status: "running",
    }));
    flushMessage(state, true);
    return { text, isError: true };
  }
  return runKnownTool(state, tool, call);
};

export const runToolCalls = async (
  state: ITurnState,
  calls: readonly IToolCall[],
  messages: Message[],
) => {
  for (const call of calls) {
    const result = await runToolCall(state, call);
    messages.push(
      toolResultOf(call.id, call.name, result.text, result.isError),
    );
  }
};
