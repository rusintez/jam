import type {
  BoardStateDoc,
  IBoardCloud,
  IBoardCommentEvent,
  IBoardCommentsApi,
  IBoardRuntime,
  IBoardVersionsApi,
} from "@uikit/board";
import type { IBoardEvent } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";

type ICloudListener = {
  onChange: (snapshot: BoardStateDoc, rev?: number) => void;
  onPresence?: (
    users: Array<{
      clientId: string;
      userId?: string;
      name: string;
      color?: string;
      picture?: string;
    }>,
  ) => void;
  onCursor?: (cursor: {
    clientId: string;
    name: string;
    color?: string;
    editing?: string | null;
    x: number;
    y: number;
  }) => void;
};

type IBoardHub = {
  subscription?: {
    close(): void;
    sendCursor(x: number, y: number, editing?: string | null): void;
  };
  cloud: Set<ICloudListener>;
  events: Set<(event: IBoardCommentEvent) => void>;
};

const hubs = new WeakMap<IShellTransport, Map<string, IBoardHub>>();

const getHub = (transport: IShellTransport, boardId: string) => {
  let map = hubs.get(transport);
  if (!map) {
    map = new Map();
    hubs.set(transport, map);
  }
  let hub = map.get(boardId);
  if (!hub) {
    hub = { cloud: new Set(), events: new Set() };
    map.set(boardId, hub);
  }
  return { hub, map };
};

const commentEventType = (
  event: IBoardEvent,
): IBoardCommentEvent["type"] | null => {
  if (event.type === "comment.created") return "comment.created";
  if (event.type === "comment.updated") return "comment.updated";
  if (event.type === "comment.deleted") return "comment.deleted";
  return null;
};

const dispatchHubEvent = (hub: IBoardHub, event: IBoardEvent) => {
  const type = commentEventType(event);
  if (!type) return;
  for (const listener of hub.events) listener({ type });
};

const ensureHubSubscription = (
  transport: IShellTransport,
  boardId: string,
  hub: IBoardHub,
) => {
  if (hub.subscription || !transport.subscribeBoard) return;
  hub.subscription = transport.subscribeBoard(boardId, {
    onSnapshot: (snapshot, rev) => {
      for (const listener of hub.cloud) {
        listener.onChange(snapshot as unknown as BoardStateDoc, rev);
      }
    },
    onPresence: users => {
      for (const listener of hub.cloud) listener.onPresence?.(users);
    },
    onCursor: cursor => {
      for (const listener of hub.cloud) {
        listener.onCursor?.({
          clientId: cursor.clientId,
          name: cursor.name,
          color: cursor.color,
          editing: cursor.editing,
          x: cursor.cursor.x,
          y: cursor.cursor.y,
        });
      }
    },
    onEvent: event => dispatchHubEvent(hub, event),
  });
};

const releaseHub = (
  transport: IShellTransport,
  boardId: string,
  hub: IBoardHub,
  map: Map<string, IBoardHub>,
) => {
  if (hub.cloud.size > 0 || hub.events.size > 0) return;
  hub.subscription?.close();
  map.delete(boardId);
  if (map.size === 0) hubs.delete(transport);
};

const subscribeShellBoard =
  (transport: IShellTransport): IBoardCloud["subscribe"] =>
  (docId, onChange, onPresence, onCursor) => {
    const { hub, map } = getHub(transport, docId);
    const listener: ICloudListener = { onChange, onPresence, onCursor };
    hub.cloud.add(listener);
    ensureHubSubscription(transport, docId, hub);
    return {
      close: () => {
        hub.cloud.delete(listener);
        releaseHub(transport, docId, hub, map);
      },
      sendCursor: (x, y, editing) => {
        hub.subscription?.sendCursor(x, y, editing ?? null);
      },
    };
  };

const subscribeBoardCommentEvents = (
  transport: IShellTransport,
  boardId: string,
  onChange: (event: IBoardCommentEvent) => void,
) => {
  const { hub, map } = getHub(transport, boardId);
  hub.events.add(onChange);
  ensureHubSubscription(transport, boardId, hub);
  return () => {
    hub.events.delete(onChange);
    releaseHub(transport, boardId, hub, map);
  };
};

const createBoardCloud = (transport: IShellTransport): IBoardCloud => ({
  load: async docId => {
    if (!transport.getBoardSnapshot) throw new Error("Boards are unavailable");
    const data = await transport.getBoardSnapshot(docId);
    if (!data.snapshot) throw new Error("Board is empty");
    return {
      ...(data.snapshot as unknown as BoardStateDoc),
      rev: data.rev,
    };
  },
  save: async (docId, snapshot, signal, baseRev) => {
    if (!transport.saveBoardSnapshot) {
      throw new Error("Saving boards is unavailable");
    }
    const result = await transport.saveBoardSnapshot(docId, snapshot as never, {
      signal,
      baseRev,
    });
    return result.rev;
  },
  uploadImage: async (docId, file) => {
    if (!transport.uploadBoardImage) {
      throw new Error("Image upload is unavailable");
    }
    const asset = await transport.uploadBoardImage(docId, file);
    return asset.url;
  },
  uploadThumbnail: async (docId, file) => {
    if (!transport.uploadBoardThumbnail) {
      throw new Error("Thumbnail upload is unavailable");
    }
    await transport.uploadBoardThumbnail(docId, file);
  },
  subscribe: subscribeShellBoard(transport),
});

const missingComments = () => {
  throw new Error("Board comments are unavailable");
};

const createBoardVersions = (
  transport: IShellTransport,
): IBoardVersionsApi => ({
  list: async docId => {
    if (!transport.listBoardVersions) {
      throw new Error("Board history is unavailable");
    }
    const data = await transport.listBoardVersions(docId);
    return { versions: data.versions as never };
  },
  snapshot: async docId => {
    if (!transport.createBoardVersion) {
      throw new Error("Board history is unavailable");
    }
    await transport.createBoardVersion(docId);
  },
  restore: async (docId, versionId) => {
    if (!transport.restoreBoardVersion) {
      throw new Error("Board history is unavailable");
    }
    await transport.restoreBoardVersion(docId, versionId);
  },
});

const anchorFields = (anchor?: {
  objectId?: string;
  offsetX?: number;
  offsetY?: number;
}) => ({
  ...(anchor?.objectId ? { objectId: anchor.objectId } : {}),
  ...(anchor?.offsetX !== undefined ? { offsetX: anchor.offsetX } : {}),
  ...(anchor?.offsetY !== undefined ? { offsetY: anchor.offsetY } : {}),
});

const commentPostFields = (
  options?: { sendToAgent?: boolean },
  threadId?: string,
) => ({
  ...(options?.sendToAgent ? { sendToAgent: true } : {}),
  ...(threadId ? { threadId } : {}),
});

const createBoardComments = (
  transport: IShellTransport,
  threadId?: string,
): IBoardCommentsApi => ({
  loadThreads: async (docId, includeResolved) => {
    if (!transport.listBoardComments) missingComments();
    return transport.listBoardComments!(docId, includeResolved) as never;
  },
  createThread: async (docId, x, y, body, anchor, options) => {
    if (!transport.createBoardComment) missingComments();
    const result = await transport.createBoardComment!(docId, {
      x,
      y,
      body,
      ...anchorFields(anchor),
      ...commentPostFields(options, threadId),
    });
    return result as never;
  },
  addReply: async (docId, commentThreadId, body, options) => {
    if (!transport.replyBoardComment) missingComments();
    const result = await transport.replyBoardComment!(docId, commentThreadId, {
      body,
      ...commentPostFields(options, threadId),
    });
    return { message: result.message } as never;
  },
  resolveThread: async (docId, commentThreadId, resolved) => {
    if (!transport.resolveBoardComment) missingComments();
    await transport.resolveBoardComment!(docId, commentThreadId, resolved);
  },
  deleteThread: async (docId, commentThreadId) => {
    if (!transport.deleteBoardComment) missingComments();
    await transport.deleteBoardComment!(docId, commentThreadId);
  },
  markThreadRead: async (docId, commentThreadId) => {
    if (!transport.markBoardCommentRead) return;
    await transport.markBoardCommentRead(docId, commentThreadId);
  },
  subscribe: (docId, onChange) =>
    subscribeBoardCommentEvents(transport, docId, onChange),
});

const createShellBoardRuntime = (
  transport: IShellTransport,
  options?: {
    threadId?: string;
    commentThreadId?: string;
    externalComments?: boolean;
    renameTitle?: boolean;
  },
): IBoardRuntime => ({
  comments: createBoardComments(transport, options?.threadId),
  versions: createBoardVersions(transport),
  initialCommentId: options?.commentThreadId,
  features: {
    embedded: true,
    agent: false,
    comments: true,
    commentAgent: Boolean(options?.threadId),
    externalComments: Boolean(options?.externalComments),
    share: false,
    versions: Boolean(transport.listBoardVersions),
    images: false,
    account: false,
    renameTitle: Boolean(options?.renameTitle),
  },
});

export { createBoardCloud, createShellBoardRuntime };
