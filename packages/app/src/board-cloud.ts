import { createBoardClient } from "@uikit/api-client";
import type { BoardStateDoc, IBoardCloud } from "@uikit/board";
import type { IBoardSnapshot } from "@uikit/protocol";

const client = createBoardClient(import.meta.env.VITE_API_URL ?? "");

export const boardCloud: IBoardCloud = {
  load: async docId => (await client.load(docId)) as unknown as BoardStateDoc,
  save: (docId, snapshot, signal, baseRev) =>
    client.save(docId, snapshot as unknown as IBoardSnapshot, signal, baseRev),
  uploadImage: (docId, file) =>
    client.uploadImage?.(docId, file) ??
    Promise.reject(new Error("Upload unavailable")),
  uploadThumbnail: (docId, file) =>
    client.uploadThumbnail?.(docId, file) ??
    Promise.reject(new Error("Thumbnail upload unavailable")),
  subscribe: (docId, onChange, onPresence, onCursor) =>
    client.subscribe?.(
      docId,
      (snapshot, rev) => onChange(snapshot as unknown as BoardStateDoc, rev),
      onPresence,
      cursor =>
        onCursor?.({
          clientId: cursor.clientId,
          name: cursor.name,
          color: cursor.color,
          editing: cursor.editing,
          x: cursor.cursor.x,
          y: cursor.cursor.y,
        }),
    ) ?? { close: () => {}, sendCursor: () => {} },
};

export const createCloudBoard = (title = "Untitled board") =>
  client.create(title);
