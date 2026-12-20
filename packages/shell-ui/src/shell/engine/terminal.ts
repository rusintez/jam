export const TERMINAL_MIN_HEIGHT = 140;
export const TERMINAL_MAX_HEIGHT = 720;
export const TERMINAL_DEFAULT_HEIGHT = 280;
export const TERMINAL_HEIGHT_STORAGE_KEY = "shell-terminal-height";

export const clampTerminalHeight = (height: number) => {
  const rounded = Number.isFinite(height)
    ? Math.round(height)
    : TERMINAL_DEFAULT_HEIGHT;
  return Math.min(TERMINAL_MAX_HEIGHT, Math.max(TERMINAL_MIN_HEIGHT, rounded));
};

export const parseTerminalHeight = (
  value: string | null | undefined,
): number => {
  if (!value) return TERMINAL_DEFAULT_HEIGHT;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? clampTerminalHeight(parsed)
    : TERMINAL_DEFAULT_HEIGHT;
};

export const terminalSocketPath = (
  workspaceId: string,
  sandboxId: string,
  tabId?: string,
) => {
  const path = `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/sandboxes/${encodeURIComponent(sandboxId)}/shell/ws`;
  return tabId ? `${path}?tabId=${encodeURIComponent(tabId)}` : path;
};

export const terminalSocketUrl = (
  workspaceId: string,
  sandboxId: string,
  tabId: string | undefined,
  origin: string,
) => {
  const url = new URL(
    terminalSocketPath(workspaceId, sandboxId, tabId),
    origin,
  );
  if (url.protocol === "https:") url.protocol = "wss:";
  else url.protocol = "ws:";
  return url.toString();
};

export type ITerminalServerFrame =
  | { type: "session_info"; session_id?: string; tty?: boolean }
  | { type: "exit"; exit_code?: number };

const sessionInfoFrame = (
  value: Record<string, unknown>,
): ITerminalServerFrame => ({
  type: "session_info",
  ...(typeof value.session_id === "string"
    ? { session_id: value.session_id }
    : {}),
  ...(typeof value.tty === "boolean" ? { tty: value.tty } : {}),
});

const exitFrame = (value: Record<string, unknown>): ITerminalServerFrame => ({
  type: "exit",
  ...(typeof value.exit_code === "number"
    ? { exit_code: value.exit_code }
    : {}),
});

export const parseTerminalServerText = (
  text: string,
): ITerminalServerFrame | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const value = parsed as Record<string, unknown>;
  if (value.type === "session_info") return sessionInfoFrame(value);
  if (value.type === "exit") return exitFrame(value);
  return null;
};
