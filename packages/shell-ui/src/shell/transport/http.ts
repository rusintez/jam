import {
  zThreadEvent,
  zWorkspaceEvent,
  type IInviteInput,
  type IInviteSummary,
  type IMeResponse,
  type ISendMessageInput,
  type ISendMessageResult,
  type IThreadEvent,
  type IThreadSnapshot,
  type IThreadSummary,
  type IWorkspaceEvent,
  type IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import type { IFixtureMode } from "./fixture-data";
import type { IShellTransport } from "./types";

const jsonHeaders = { "content-type": "application/json" };

const responseJson = async <T>(response: Response): Promise<T> => {
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok)
    throw new Error(data?.error ?? `Request failed (${response.status})`);
  if (data === null) throw new Error("Empty response");
  return data;
};

const wsUrl = (path: string) =>
  `${globalThis.location.protocol === "https:" ? "wss:" : "ws:"}//${globalThis.location.host}${path}`;

const reconnectable = <T>(
  url: string,
  parse: (value: unknown) => T | null,
  onEvent: (event: T) => void,
  after: () => number,
) => {
  let closed = false;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const connect = () => {
    if (closed) return;
    const target = `${url}${url.includes("?") ? "&" : "?"}after=${after()}`;
    socket = new WebSocket(target);
    socket.addEventListener("message", event => {
      try {
        const parsed = parse(JSON.parse(String(event.data)));
        if (parsed) onEvent(parsed);
      } catch {
        // Ignore malformed frames.
      }
    });
    socket.addEventListener("close", () => {
      if (closed) return;
      timer = setTimeout(connect, 900);
    });
  };
  connect();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    socket?.close();
  };
};

const makeRequester = (baseUrl: string) => {
  const api = (path: string, init?: RequestInit) =>
    fetch(`${baseUrl}${path}`, { credentials: "include", ...init });
  return <T>(path: string, init?: RequestInit): Promise<T> =>
    api(path, init).then(responseJson<T>);
};

const createHttpSession = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    setMode: (mode: IFixtureMode) =>
      requestJson<void>("/api/shell/dev/session", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          email: mode === "principal" ? "avery@acme.test" : "jordan@acme.test",
        }),
      }),
    getMe: () => requestJson<IMeResponse>("/api/shell/me"),
    listWorkspace: (workspaceId: string) =>
      requestJson<IWorkspaceHome>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/home`,
      ),
    getThreadSnapshot: (threadId: string) =>
      requestJson<IThreadSnapshot>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/snapshot`,
      ),
  };
};

const createHttpMutations = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    sendMessage: (threadId: string, input: ISendMessageInput) =>
      requestJson<ISendMessageResult>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/messages`,
        { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    createThread: (input: {
      workspaceId: string;
      projectId?: string | null;
      title: string;
      readOnly?: boolean;
      sandboxIds?: string[];
    }) =>
      requestJson<IThreadSummary>("/api/shell/threads", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
    inviteToThread: (input: IInviteInput) =>
      requestJson<IInviteSummary>(
        `/api/shell/threads/${encodeURIComponent(input.threadId)}/members/invite`,
        { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    cancelRun: async (threadId: string, runId: string) => {
      await requestJson(
        `/api/shell/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/cancel`,
        { method: "POST" },
      );
    },
  };
};

const createHttpSandboxMutations = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    createSandbox: (workspaceId: string, name: string) =>
      requestJson<import("@uikit/shell-api/contracts").ISandboxSummary>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/sandboxes`,
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ name }),
        },
      ),
    linkSandboxToThread: async (threadId: string, sandboxId: string) => {
      await requestJson(
        `/api/shell/threads/${encodeURIComponent(threadId)}/sandboxes`,
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ sandboxId }),
        },
      );
    },
  };
};

const subscribeWorkspace = (
  workspaceId: string,
  onEvent: (event: IWorkspaceEvent) => void,
) =>
  reconnectable(
    wsUrl(`/api/shell/workspaces/${encodeURIComponent(workspaceId)}/ws`),
    value => {
      const parsed = zWorkspaceEvent.safeParse(value);
      return parsed.success ? parsed.data : null;
    },
    onEvent,
    () => Date.now(),
  );

const subscribeThread = (
  threadId: string,
  after: number,
  onEvent: (event: IThreadEvent) => void,
) => {
  let lastSeq = after;
  return reconnectable(
    wsUrl(`/api/shell/threads/${encodeURIComponent(threadId)}/ws`),
    value => {
      const parsed = zThreadEvent.safeParse(value);
      return parsed.success ? parsed.data : null;
    },
    event => {
      lastSeq = Math.max(lastSeq, event.seq);
      onEvent(event);
    },
    () => lastSeq,
  );
};

export const createHttpTransport = (
  baseUrl = "",
): IShellTransport & {
  setMode: (mode: IFixtureMode) => Promise<void>;
} => {
  return {
    ...createHttpSession(baseUrl),
    ...createHttpMutations(baseUrl),
    ...createHttpSandboxMutations(baseUrl),
    subscribeWorkspace,
    subscribeThread,
  };
};
