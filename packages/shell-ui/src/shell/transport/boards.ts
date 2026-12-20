import { zBoardWsServer } from "@uikit/shell-api/contracts";
import type {
  IBoardAsset,
  IBoardCommentCreate,
  IBoardCommentReply,
  IBoardCommentThread,
  IBoardCreateInput,
  IBoardLinkList,
  IBoardList,
  IBoardRenameInput,
  IBoardSaveResult,
  IBoardSnapshot,
  IBoardSummary,
  IBoardVersionList,
  IBoardWsServer,
} from "@uikit/shell-api/contracts";
import type { IShellBoardSubscriptionHandlers, IShellTransport } from "./types";

const jsonHeaders = { "content-type": "application/json" };

const requestJson = async <T>(
  baseUrl: string,
  path: string,
  init?: RequestInit,
) => {
  const response = await fetch(`${baseUrl}${path}`, {
    credentials: "include",
    ...init,
  });
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) {
    throw new Error(data?.error ?? `Request failed (${response.status})`);
  }
  return data as T;
};

const boardBase = (boardId: string) =>
  `/api/shell/boards/${encodeURIComponent(boardId)}`;

const socketUrl = (baseUrl: string, boardId: string) => {
  const origin = baseUrl || (globalThis.location?.origin ?? "http://localhost");
  const url = new URL(`${boardBase(boardId)}/ws`, origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url;
};

const parseBoardFrame = (data: unknown): IBoardWsServer | null => {
  if (typeof data !== "string") return null;
  try {
    const parsed = zBoardWsServer.safeParse(JSON.parse(data));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

const handleBoardSnapshotFrame = (
  frame: IBoardWsServer,
  handlers: IShellBoardSubscriptionHandlers,
) => {
  if (frame.t === "welcome") {
    if (frame.snapshot) handlers.onSnapshot(frame.snapshot, frame.rev);
    return;
  }
  if (frame.t === "snapshot") {
    handlers.onSnapshot(frame.snapshot, frame.rev);
  }
};

const dispatchBoardFrame = (
  frame: IBoardWsServer,
  handlers: IShellBoardSubscriptionHandlers,
) => {
  if (frame.t === "presence") {
    handlers.onPresence?.(frame.users);
    return;
  }
  if (frame.t === "cursor") {
    handlers.onCursor?.({
      clientId: frame.clientId,
      name: frame.name,
      color: frame.color,
      editing: frame.editing,
      cursor: frame.cursor,
    });
    return;
  }
  if (frame.t === "event") {
    handlers.onEvent?.(frame.event);
    return;
  }
  handleBoardSnapshotFrame(frame, handlers);
};

type IBoardSocketState = {
  closed: boolean;
  attempts: number;
  retryTimer?: ReturnType<typeof setTimeout>;
  heartbeat?: ReturnType<typeof setInterval>;
  socket?: WebSocket;
};

const stopBoardHeartbeat = (state: IBoardSocketState) => {
  if (!state.heartbeat) return;
  globalThis.clearInterval(state.heartbeat);
  state.heartbeat = undefined;
};

const connectBoardSocket = (
  baseUrl: string,
  boardId: string,
  handlers: IShellBoardSubscriptionHandlers,
  state: IBoardSocketState,
) => {
  const socket = new WebSocket(socketUrl(baseUrl, boardId).toString());
  state.socket = socket;
  socket.addEventListener("open", () => {
    state.attempts = 0;
    stopBoardHeartbeat(state);
    state.heartbeat = globalThis.setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ t: "ping" }));
      }
    }, 25_000);
  });
  socket.addEventListener("message", event => {
    const frame = parseBoardFrame(event.data);
    if (frame) dispatchBoardFrame(frame, handlers);
  });
  socket.addEventListener("error", () => socket.close());
  socket.addEventListener("close", () => {
    stopBoardHeartbeat(state);
    if (state.closed) return;
    const delay = Math.min(1000 * 2 ** state.attempts++, 10_000);
    state.retryTimer = globalThis.setTimeout(
      () => connectBoardSocket(baseUrl, boardId, handlers, state),
      delay,
    );
  });
};

const subscribeBoard = (
  baseUrl: string,
  boardId: string,
  handlers: IShellBoardSubscriptionHandlers,
) => {
  const state: IBoardSocketState = {
    closed: false,
    attempts: 0,
  };
  connectBoardSocket(baseUrl, boardId, handlers, state);
  return {
    close: () => {
      state.closed = true;
      stopBoardHeartbeat(state);
      if (state.retryTimer) globalThis.clearTimeout(state.retryTimer);
      state.socket?.close();
    },
    sendCursor: (x: number, y: number, editing: string | null = null) => {
      if (state.socket?.readyState !== WebSocket.OPEN) return;
      state.socket.send(
        JSON.stringify({ t: "presence", cursor: { x, y }, editing }),
      );
    },
  };
};

const listWorkspaceBoards = (
  baseUrl: string,
  workspaceId: string,
  query?: { threadId?: string },
): Promise<IBoardList> => {
  const suffix = query?.threadId
    ? `?threadId=${encodeURIComponent(query.threadId)}`
    : "";
  return requestJson(
    baseUrl,
    `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/boards${suffix}`,
  );
};

const snapshotHeaders = (baseRev?: number) => ({
  ...jsonHeaders,
  ...(baseRev === undefined ? {} : { "if-match": String(baseRev) }),
});

const saveBoardSnapshot = async (
  baseUrl: string,
  boardId: string,
  snapshot: IBoardSnapshot,
  options?: { baseRev?: number; signal?: AbortSignal },
): Promise<IBoardSaveResult> => {
  const response = await fetch(`${baseUrl}${boardBase(boardId)}/snapshot`, {
    method: "PUT",
    credentials: "include",
    headers: snapshotHeaders(options?.baseRev),
    body: JSON.stringify(snapshot),
    signal: options?.signal,
  });
  const data = (await response.json().catch(() => null)) as
    | (IBoardSaveResult & { error?: string })
    | null;
  if (!response.ok) {
    throw new Error(
      `${data?.error ?? "Could not save board"} (${response.status})`,
    );
  }
  return data as IBoardSaveResult;
};

const uploadBoardImage = async (
  baseUrl: string,
  boardId: string,
  file: Blob,
): Promise<IBoardAsset> => {
  const form = new FormData();
  form.append("file", file, "image");
  const response = await fetch(`${baseUrl}${boardBase(boardId)}/assets`, {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const data = (await response.json().catch(() => null)) as
    | (IBoardAsset & { error?: string })
    | null;
  if (!response.ok) {
    throw new Error(
      data?.error ?? `Could not upload image (${response.status})`,
    );
  }
  return data as IBoardAsset;
};

const uploadBoardThumbnail = async (
  baseUrl: string,
  boardId: string,
  file: Blob,
) => {
  const response = await fetch(`${baseUrl}${boardBase(boardId)}/thumbnail`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": file.type },
    body: file,
  });
  if (!response.ok) {
    throw new Error(`Could not upload thumbnail (${response.status})`);
  }
};

const boardCommentReadMethods = (baseUrl: string) => ({
  listBoardComments: (
    boardId: string,
    includeResolved?: boolean,
  ): Promise<{ threads: IBoardCommentThread[] }> =>
    requestJson(
      baseUrl,
      `${boardBase(boardId)}/comments${includeResolved ? "?resolved=1" : ""}`,
    ),
  markBoardCommentRead: async (boardId: string, threadId: string) => {
    await requestJson(
      baseUrl,
      `${boardBase(boardId)}/comments/${encodeURIComponent(threadId)}/read`,
      { method: "POST" },
    );
  },
});

const boardCommentWriteMethods = (baseUrl: string) => ({
  createBoardComment: (
    boardId: string,
    input: IBoardCommentCreate,
  ): Promise<{ thread: IBoardCommentThread }> =>
    requestJson(baseUrl, `${boardBase(boardId)}/comments`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(input),
    }),
  replyBoardComment: (
    boardId: string,
    threadId: string,
    input: IBoardCommentReply,
  ) =>
    requestJson<{ message: unknown; thread: IBoardCommentThread }>(
      baseUrl,
      `${boardBase(boardId)}/comments/${encodeURIComponent(threadId)}/messages`,
      {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      },
    ),
  resolveBoardComment: (
    boardId: string,
    threadId: string,
    resolved: boolean,
  ): Promise<IBoardCommentThread> =>
    requestJson(
      baseUrl,
      `${boardBase(boardId)}/comments/${encodeURIComponent(threadId)}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ resolved }),
      },
    ),
  deleteBoardComment: async (boardId: string, threadId: string) => {
    await requestJson(
      baseUrl,
      `${boardBase(boardId)}/comments/${encodeURIComponent(threadId)}`,
      { method: "DELETE" },
    );
  },
});
const boardMetaMethods = (baseUrl: string) => ({
  listWorkspaceBoards: (
    workspaceId: string,
    query?: { threadId?: string },
  ): Promise<IBoardList> => listWorkspaceBoards(baseUrl, workspaceId, query),
  listThreadBoards: (threadId: string): Promise<IBoardList> =>
    requestJson(
      baseUrl,
      `/api/shell/threads/${encodeURIComponent(threadId)}/boards`,
    ),
  getBoard: (boardId: string): Promise<IBoardSummary> =>
    requestJson(baseUrl, boardBase(boardId)),
  getBoardLinks: (boardId: string): Promise<IBoardLinkList> =>
    requestJson(baseUrl, `${boardBase(boardId)}/links`),
  createBoard: (
    workspaceId: string,
    input: IBoardCreateInput,
  ): Promise<IBoardSummary> =>
    requestJson(
      baseUrl,
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/boards`,
      {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      },
    ),
  renameBoard: (
    boardId: string,
    input: IBoardRenameInput,
  ): Promise<IBoardSummary> =>
    requestJson(baseUrl, boardBase(boardId), {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(input),
    }),
  archiveBoard: async (boardId: string) => {
    await requestJson(baseUrl, `${boardBase(boardId)}/archive`, {
      method: "POST",
    });
  },
});

const boardShareMethods = (baseUrl: string) => ({
  getBoardShare: (boardId: string): Promise<{ token: string | null }> =>
    requestJson(baseUrl, `${boardBase(boardId)}/share`),
  setBoardShare: (
    boardId: string,
    enabled: boolean,
  ): Promise<{ token: string | null }> =>
    requestJson(baseUrl, `${boardBase(boardId)}/share`, {
      method: enabled ? "POST" : "DELETE",
    }),
});

const boardVersionMethods = (baseUrl: string) => ({
  listBoardVersions: (boardId: string): Promise<IBoardVersionList> =>
    requestJson(baseUrl, `${boardBase(boardId)}/versions`),
  createBoardVersion: async (boardId: string) => {
    await requestJson(baseUrl, `${boardBase(boardId)}/versions`, {
      method: "POST",
    });
  },
  restoreBoardVersion: async (boardId: string, versionId: string) => {
    await requestJson(
      baseUrl,
      `${boardBase(boardId)}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: "POST" },
    );
  },
});

const boardSnapshotMethods = (baseUrl: string) => ({
  getBoardSnapshot: (boardId: string) =>
    requestJson<{ snapshot: IBoardSnapshot | null; rev: number }>(
      baseUrl,
      `${boardBase(boardId)}/snapshot`,
    ),
  saveBoardSnapshot: (
    boardId: string,
    snapshot: IBoardSnapshot,
    options?: { baseRev?: number; signal?: AbortSignal },
  ) => saveBoardSnapshot(baseUrl, boardId, snapshot, options),
  uploadBoardImage: (boardId: string, file: Blob) =>
    uploadBoardImage(baseUrl, boardId, file),
  uploadBoardThumbnail: (boardId: string, file: Blob) =>
    uploadBoardThumbnail(baseUrl, boardId, file),
  subscribeBoard: (
    boardId: string,
    handlers: IShellBoardSubscriptionHandlers,
  ) => subscribeBoard(baseUrl, boardId, handlers),
});

export const createBoardTransport = (
  baseUrl: string,
): Pick<
  IShellTransport,
  | "listWorkspaceBoards"
  | "listThreadBoards"
  | "getBoard"
  | "getBoardLinks"
  | "getBoardShare"
  | "setBoardShare"
  | "listBoardVersions"
  | "createBoardVersion"
  | "restoreBoardVersion"
  | "createBoard"
  | "renameBoard"
  | "archiveBoard"
  | "getBoardSnapshot"
  | "saveBoardSnapshot"
  | "uploadBoardImage"
  | "uploadBoardThumbnail"
  | "subscribeBoard"
  | "listBoardComments"
  | "createBoardComment"
  | "replyBoardComment"
  | "resolveBoardComment"
  | "deleteBoardComment"
  | "markBoardCommentRead"
> => ({
  ...boardMetaMethods(baseUrl),
  ...boardShareMethods(baseUrl),
  ...boardVersionMethods(baseUrl),
  ...boardSnapshotMethods(baseUrl),
  ...boardCommentReadMethods(baseUrl),
  ...boardCommentWriteMethods(baseUrl),
});
