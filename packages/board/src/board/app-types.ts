import type { BoardStateDoc } from "./model";

export type IBoardPresenceUser = {
  clientId: string;
  userId?: string;
  name: string;
  color?: string;
  picture?: string;
};

export type IBoardCursor = {
  clientId: string;
  name: string;
  color?: string;
  editing?: string | null;
  x: number;
  y: number;
};

export type IBoardSubscription = {
  close(): void;
  sendCursor(x: number, y: number, editing?: string | null): void;
};

export type BoardRole = "owner" | "editor" | "viewer";

export type BoardUser = {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

export type IBoardCloud = {
  load(docId: string): Promise<BoardStateDoc & { rev?: number }>;
  save(
    docId: string,
    snapshot: BoardStateDoc,
    signal?: AbortSignal,
    baseRev?: number,
  ): Promise<number>;
  uploadImage?: (docId: string, file: Blob) => Promise<string>;
  uploadThumbnail?: (docId: string, file: Blob) => Promise<void>;
  subscribe?: (
    docId: string,
    onChange: (snapshot: BoardStateDoc, rev?: number) => void,
    onPresence?: (users: IBoardPresenceUser[]) => void,
    onCursor?: (cursor: IBoardCursor) => void,
  ) => IBoardSubscription;
};
