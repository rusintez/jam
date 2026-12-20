import * as React from "react";
import { FitAddon, init, Terminal, type ITheme } from "ghostty-web";
import { Button } from "@/components/ui/button";
import type { IResolvedTheme } from "../../engine/theme";
import {
  parseTerminalServerText,
  terminalSocketUrl,
} from "../../engine/terminal";
import { useShellTheme } from "../theme";

type ITerminalStatus =
  | "connecting"
  | "connected"
  | "disconnected"
  | "exited"
  | "error";
type ITerminalRefs = {
  containerRef: React.RefObject<HTMLDivElement | null>;
  terminalRef: React.RefObject<Terminal | null>;
  fitRef: React.RefObject<FitAddon | null>;
  socketRef: React.RefObject<WebSocket | null>;
};

let terminalInit: Promise<void> | null = null;
const loadTerminalFont = async () => {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await document.fonts.load('12px "Geist Mono Variable"');
  } catch {
    // Fall back to the system monospace stack when the font cannot load.
  }
};
const ensureTerminalEngine = () => {
  terminalInit ??= Promise.all([init(), loadTerminalFont()])
    .then(() => undefined)
    .catch(error => {
      terminalInit = null;
      throw error;
    });
  return terminalInit;
};

const terminalTheme = (resolved: IResolvedTheme): ITheme =>
  resolved === "dark"
    ? {
        background: "#0b0b0c",
        foreground: "#f4f4f5",
        cursor: "#f4f4f5",
        selectionBackground: "#52525b",
        black: "#18181b",
        brightBlack: "#71717a",
      }
    : {
        background: "#ffffff",
        foreground: "#18181b",
        cursor: "#18181b",
        selectionBackground: "#cbd5e1",
        black: "#18181b",
        brightBlack: "#71717a",
      };

const writeServerFrame = (
  terminal: Terminal,
  data: string | ArrayBuffer | Blob,
  onExit: (code: number | undefined) => void,
) => {
  if (typeof data === "string") {
    const frame = parseTerminalServerText(data);
    if (frame?.type === "session_info") return;
    if (frame?.type === "exit") {
      onExit(frame.exit_code);
      return;
    }
    terminal.write(data);
    return;
  }
  if (data instanceof ArrayBuffer) {
    terminal.write(new Uint8Array(data));
    return;
  }
  void data.arrayBuffer().then(buffer => {
    terminal.write(new Uint8Array(buffer));
  });
};

const terminalOptions = (theme: ITheme) => {
  const cssMono = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-mono")
    .trim();
  return {
    cursorBlink: true,
    convertEol: false,
    fontFamily:
      cssMono ||
      '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    fontSize: 12,
    scrollback: 5000,
    theme,
  };
};

const setupTerminal = (
  container: HTMLDivElement,
  refs: ITerminalRefs,
  sendResize: () => void,
  theme: ITheme,
) => {
  const terminal = new Terminal(terminalOptions(theme));
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  terminal.open(container);
  refs.terminalRef.current = terminal;
  refs.fitRef.current = fit;
  const fitNow = () => {
    try {
      fit.fit();
    } catch {
      // The dock may be hidden while the container has no measurable size.
    }
  };
  fitNow();
  const observer =
    typeof ResizeObserver === "function" ? new ResizeObserver(fitNow) : null;
  observer?.observe(container);
  const encoder = new TextEncoder();
  const dataSub = terminal.onData(data => {
    const socket = refs.socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(encoder.encode(data));
    }
  });
  const resizeSub = terminal.onResize(sendResize);
  return () => {
    observer?.disconnect();
    dataSub.dispose();
    resizeSub.dispose();
    fit.dispose();
    terminal.dispose();
    refs.terminalRef.current = null;
    refs.fitRef.current = null;
  };
};

const useTerminalInstance = (
  refs: ITerminalRefs,
  sendResize: () => void,
  initialTheme: ITheme,
) => {
  const [ready, setReady] = React.useState(false);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    const container = refs.containerRef.current;
    if (!container) return;
    let alive = true;
    let cleanup: (() => void) | undefined;
    void ensureTerminalEngine()
      .then(() => {
        if (!alive) return;
        cleanup = setupTerminal(container, refs, sendResize, initialTheme);
        setReady(true);
      })
      .catch(cause => {
        if (alive) {
          setError(
            cause instanceof Error ? cause.message : "Could not load terminal",
          );
        }
      });
    return () => {
      alive = false;
      cleanup?.();
    };
  }, [initialTheme, refs, sendResize]);
  return { ready, error };
};

type ITerminalSocketArgs = {
  refs: ITerminalRefs;
  sendResize: () => void;
  setStatus: (status: ITerminalStatus) => void;
  setNotice: (notice: string) => void;
};

const attachTerminalSocket = (socket: WebSocket, args: ITerminalSocketArgs) => {
  const onOpen = () => {
    args.setStatus("connected");
    const terminal = args.refs.terminalRef.current;
    terminal?.reset();
    try {
      args.refs.fitRef.current?.fit();
    } catch {
      // Ignore fit before layout settles.
    }
    args.sendResize();
    terminal?.focus();
  };
  const onMessage = (event: MessageEvent) => {
    const terminal = args.refs.terminalRef.current;
    if (!terminal) return;
    writeServerFrame(terminal, event.data, code => {
      args.setStatus("exited");
      args.setNotice(
        code === undefined ? "Shell exited" : `Shell exited (${code})`,
      );
    });
  };
  const onClose = (event: CloseEvent) => {
    if (args.refs.socketRef.current !== socket) return;
    args.setStatus(
      event.code === 1000 && event.reason.startsWith("exit")
        ? "exited"
        : "disconnected",
    );
    args.setNotice(event.reason || "Connection closed");
  };
  const onError = () => {
    args.setNotice("Could not connect to workspace shell");
  };
  socket.addEventListener("open", onOpen);
  socket.addEventListener("message", onMessage);
  socket.addEventListener("close", onClose);
  socket.addEventListener("error", onError);
  return () => {
    socket.removeEventListener("open", onOpen);
    socket.removeEventListener("message", onMessage);
    socket.removeEventListener("close", onClose);
    socket.removeEventListener("error", onError);
  };
};

const useTerminalSocket = (
  workspaceId: string,
  sandboxId: string,
  tabId: string,
  refs: ITerminalRefs,
  sendResize: () => void,
  setStatus: (status: ITerminalStatus) => void,
  setNotice: (notice: string) => void,
  ready: boolean,
) => {
  const { socketRef } = refs;
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    const origin = globalThis.location?.origin ?? "";
    if (!origin || !ready || attempt < 0) return;
    const socket = new WebSocket(
      terminalSocketUrl(workspaceId, sandboxId, tabId, origin),
    );
    socket.binaryType = "arraybuffer";
    socketRef.current = socket;
    setStatus("connecting");
    setNotice("");
    const detach = attachTerminalSocket(socket, {
      refs,
      sendResize,
      setStatus,
      setNotice,
    });
    return () => {
      detach();
      socket.close();
    };
  }, [
    workspaceId,
    sandboxId,
    tabId,
    attempt,
    ready,
    refs,
    socketRef,
    sendResize,
    setStatus,
    setNotice,
  ]);
  return React.useCallback(() => setAttempt(current => current + 1), []);
};

const useTerminalRefs = () => {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const terminalRef = React.useRef<Terminal | null>(null);
  const fitRef = React.useRef<FitAddon | null>(null);
  const socketRef = React.useRef<WebSocket | null>(null);
  const refs = React.useMemo<ITerminalRefs>(
    () => ({ containerRef, terminalRef, fitRef, socketRef }),
    [],
  );
  return { containerRef, refs };
};

const useTerminalFocus = (
  active: boolean,
  ready: boolean,
  refs: ITerminalRefs,
  sendResize: () => void,
) => {
  React.useEffect(() => {
    const terminal = refs.terminalRef.current;
    if (!terminal || !ready) return;
    if (!active) {
      terminal.blur();
      return;
    }
    try {
      refs.fitRef.current?.fit();
    } catch {
      // Ignore fit before layout settles.
    }
    sendResize();
    terminal.focus();
  }, [active, ready, refs, sendResize]);
};

const useTerminalController = (
  workspaceId: string,
  sandboxId: string,
  tabId: string,
  active: boolean,
  resolved: IResolvedTheme,
) => {
  const { containerRef, refs } = useTerminalRefs();
  const [initialTheme] = React.useState(() => terminalTheme(resolved));
  const [status, setStatus] = React.useState<ITerminalStatus>("connecting");
  const [notice, setNotice] = React.useState("");
  const sendResize = React.useCallback(() => {
    const terminal = refs.terminalRef.current;
    const socket = refs.socketRef.current;
    if (!terminal || !socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(
      JSON.stringify({
        type: "resize",
        rows: terminal.rows,
        cols: terminal.cols,
      }),
    );
  }, [refs]);
  const { ready, error: engineError } = useTerminalInstance(
    refs,
    sendResize,
    initialTheme,
  );
  React.useEffect(() => {
    refs.terminalRef.current?.renderer?.setTheme(terminalTheme(resolved));
  }, [refs, resolved]);
  const reconnect = useTerminalSocket(
    workspaceId,
    sandboxId,
    tabId,
    refs,
    sendResize,
    setStatus,
    setNotice,
    ready,
  );
  useTerminalFocus(active, ready, refs, sendResize);
  return { containerRef, status, notice, reconnect, engineError };
};

function TerminalStatus({
  status,
  notice,
  onReconnect,
}: {
  status: ITerminalStatus;
  notice: string;
  onReconnect: () => void;
}) {
  const message =
    status === "connecting"
      ? "Connecting to workspace shell…"
      : notice || "Workspace shell disconnected";
  return (
    <div className="shell-terminal-status" role="status">
      <span>{message}</span>
      {status === "disconnected" || status === "exited" ? (
        <Button size="sm" variant="secondary" onClick={onReconnect}>
          Reconnect
        </Button>
      ) : null}
    </div>
  );
}

export function TerminalSession({
  workspaceId,
  sandboxId,
  tabId,
  active,
}: {
  workspaceId: string;
  sandboxId: string;
  tabId: string;
  active: boolean;
}) {
  const { resolved } = useShellTheme();
  const { containerRef, status, notice, reconnect, engineError } =
    useTerminalController(workspaceId, sandboxId, tabId, active, resolved);
  const effectiveStatus = engineError ? "error" : status;
  return (
    <div className="shell-terminal-session" data-theme={resolved}>
      <div ref={containerRef} className="shell-terminal-canvas" />
      {effectiveStatus === "connected" ? null : (
        <TerminalStatus
          status={effectiveStatus}
          notice={engineError || notice}
          onReconnect={reconnect}
        />
      )}
    </div>
  );
}
