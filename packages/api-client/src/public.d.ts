import type {
  IBoardSnapshot,
  ICursorMessage,
  IDocSummary,
  IPresenceUser,
} from "@uikit/protocol";

export type IBoardSubscription = {
  close(): void;
  sendCursor(x: number, y: number, editing?: string | null): void;
};

export type IBoardApiClient = {
  create(title?: string): Promise<IDocSummary>;
  load(docId: string): Promise<IBoardSnapshot & { rev?: number }>;
  save(
    docId: string,
    snapshot: IBoardSnapshot,
    signal?: AbortSignal,
    baseRev?: number,
  ): Promise<number>;
  uploadImage?(docId: string, file: Blob): Promise<string>;
  uploadThumbnail?(docId: string, file: Blob): Promise<void>;
  subscribe?(
    docId: string,
    onChange: (snapshot: IBoardSnapshot, rev?: number) => void,
    onPresence?: (users: IPresenceUser[]) => void,
    onCursor?: (cursor: ICursorMessage) => void,
  ): IBoardSubscription;
};

export declare const createBoardClient: (baseUrl: string) => IBoardApiClient;
