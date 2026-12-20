import type {
  BoardStateDoc,
  IBoardCloud,
  IBoardCommentsApi,
  IBoardRuntime,
  IBoardVersionsApi,
} from "@uikit/board";
import type { IShellTransport } from "../../transport/types";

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

const subscribeShellBoard =
  (transport: IShellTransport): IBoardCloud["subscribe"] =>
  (docId, onChange, onPresence, onCursor) => {
    if (!transport.subscribeBoard) {
      return { close: () => {}, sendCursor: () => {} };
    }
    return transport.subscribeBoard(docId, {
      onSnapshot: (snapshot, rev) =>
        onChange(snapshot as unknown as BoardStateDoc, rev),
      onPresence: users => {
        onPresence?.(
          users.map(user => ({
            clientId: user.clientId,
            userId: user.userId,
            name: user.name,
            color: user.color,
            picture: user.picture,
          })),
        );
      },
      onCursor: cursor => {
        onCursor?.({
          clientId: cursor.clientId,
          name: cursor.name,
          color: cursor.color,
          editing: cursor.editing,
          x: cursor.cursor.x,
          y: cursor.cursor.y,
        });
      },
    });
  };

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

const createBoardComments = (
  transport: IShellTransport,
): IBoardCommentsApi => ({
  loadThreads: async docId => {
    if (!transport.listBoardComments) missingComments();
    return transport.listBoardComments!(docId) as never;
  },
  createThread: async (docId, x, y, body, anchor) => {
    if (!transport.createBoardComment) missingComments();
    const result = await transport.createBoardComment!(docId, {
      x,
      y,
      body,
      ...(anchor?.objectId ? { objectId: anchor.objectId } : {}),
      ...(anchor?.offsetX !== undefined ? { offsetX: anchor.offsetX } : {}),
      ...(anchor?.offsetY !== undefined ? { offsetY: anchor.offsetY } : {}),
    });
    return result as never;
  },
  addReply: async (docId, threadId, body) => {
    if (!transport.replyBoardComment) missingComments();
    const result = await transport.replyBoardComment!(docId, threadId, {
      body,
    });
    return { message: result.message } as never;
  },
  resolveThread: async (docId, threadId, resolved) => {
    if (!transport.resolveBoardComment) missingComments();
    await transport.resolveBoardComment!(docId, threadId, resolved);
  },
  deleteThread: async (docId, threadId) => {
    if (!transport.deleteBoardComment) missingComments();
    await transport.deleteBoardComment!(docId, threadId);
  },
  markThreadRead: async (docId, commentThreadId) => {
    if (!transport.markBoardCommentRead) return;
    await transport.markBoardCommentRead(docId, commentThreadId);
  },
});

const createShellBoardRuntime = (
  transport: IShellTransport,
): IBoardRuntime => ({
  comments: createBoardComments(transport),
  versions: createBoardVersions(transport),
  initialCommentId: options?.commentThreadId,
  features: {
    embedded: true,
    agent: false,
    comments: true,
    share: false,
    versions: Boolean(transport.listBoardVersions),
    images: false,
    account: false,
    renameTitle: false,
  },
});

export { createBoardCloud, createShellBoardRuntime };
