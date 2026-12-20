import * as React from "react";
import { createAgent } from "@ui-sdk/react/agent";
import type { StateOf } from "@ui-sdk/core";
import { shell } from "../shell";

type ShellState = StateOf<typeof shell, "root">;
type AgentBridge = ReturnType<typeof createAgent>;

type IUiToolFrame = {
  type?: string;
  callId?: string;
  tool?: "snapshot" | "query" | "act";
  input?: unknown;
};

type IBridgeConnection = {
  closed: boolean;
  attempts: number;
  retryTimer: number;
  heartbeat: number;
  socket?: WebSocket;
};

const bridgeSocket = (threadId: string) => {
  const url = new URL(
    `/api/shell/threads/${encodeURIComponent(threadId)}/ui-bridge/ws`,
    window.location.origin,
  );
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url;
};

const sendUiResult = (
  socket: WebSocket | undefined,
  callId: string,
  ok: boolean,
  value: unknown,
) => {
  if (socket?.readyState !== WebSocket.OPEN) return;
  socket.send(
    JSON.stringify(
      ok
        ? { type: "ui_tool_result", callId, ok: true, result: value }
        : {
            type: "ui_tool_result",
            callId,
            ok: false,
            error:
              value instanceof Error
                ? value.message
                : "UI bridge action failed",
          },
    ),
  );
};

const executeUiTool = async (
  bridge: AgentBridge,
  frame: IUiToolFrame,
  socket: WebSocket | undefined,
) => {
  if (!frame.callId || !frame.tool) return;
  try {
    let result: unknown;
    if (frame.tool === "snapshot") {
      result = bridge.snapshot();
    } else if (frame.tool === "query") {
      result = await bridge.query(
        (frame.input ?? {}) as Parameters<typeof bridge.query>[0],
      );
    } else {
      result = await bridge.act(
        (frame.input ?? { steps: [] }) as Parameters<typeof bridge.act>[0],
      );
    }
    sendUiResult(socket, frame.callId, true, result);
  } catch (error) {
    sendUiResult(socket, frame.callId, false, error);
  }
};

const handleUiSocketMessage = (
  bridge: AgentBridge,
  connection: IBridgeConnection,
  data: unknown,
) => {
  if (typeof data !== "string") return;
  try {
    const frame = JSON.parse(data) as IUiToolFrame;
    if (frame.type === "ui_tool_call") {
      void executeUiTool(bridge, frame, connection.socket);
    }
  } catch {
    // Ignore malformed frames.
  }
};

const stopHeartbeat = (connection: IBridgeConnection) => {
  if (connection.heartbeat) window.clearInterval(connection.heartbeat);
};

const connectUiBridgeSocket = (
  bridge: AgentBridge,
  threadId: string,
  connection: IBridgeConnection,
) => {
  const socket = new WebSocket(bridgeSocket(threadId));
  connection.socket = socket;
  socket.addEventListener("open", () => {
    connection.attempts = 0;
    stopHeartbeat(connection);
    connection.heartbeat = window.setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "ui_ping" }));
      }
    }, 25_000);
  });
  socket.addEventListener("message", event =>
    handleUiSocketMessage(bridge, connection, event.data),
  );
  socket.addEventListener("error", () => socket.close());
  socket.addEventListener("close", () => {
    stopHeartbeat(connection);
    if (connection.closed) return;
    const delay = Math.min(1000 * 2 ** connection.attempts++, 10_000);
    connection.retryTimer = window.setTimeout(
      () => connectUiBridgeSocket(bridge, threadId, connection),
      delay,
    );
  });
};

const openUiBridgeSocket = (
  bridge: AgentBridge,
  threadId: string,
): IBridgeConnection => {
  const connection: IBridgeConnection = {
    closed: false,
    attempts: 0,
    retryTimer: 0,
    heartbeat: 0,
  };
  connectUiBridgeSocket(bridge, threadId, connection);
  return connection;
};

const closeUiBridgeSocket = (connection: IBridgeConnection) => {
  connection.closed = true;
  stopHeartbeat(connection);
  window.clearTimeout(connection.retryTimer);
  connection.socket?.close();
};

const SAFE_UI_ACTIONS: Record<string, true> = {
  selectObject: true,
  setTool: true,
  fitAll: true,
  openBoard: true,
  openArtifact: true,
  openLibrary: true,
  openDrive: true,
  openThread: true,
  closeStudio: true,
};

export function UiAgentBridge({ state }: { state: ShellState }) {
  const bridge = React.useMemo(
    () => createAgent({ allow: step => SAFE_UI_ACTIONS[step.action] === true }),
    [],
  );
  const threadId = state.activeThreadId;
  const userId = state.me?.user.id ?? "";
  React.useEffect(() => {
    if (!threadId || !userId) return;
    const connection = openUiBridgeSocket(bridge, threadId);
    return () => closeUiBridgeSocket(connection);
  }, [bridge, threadId, userId]);
  return null;
}
