import type { BoardStateDoc } from "./model";
import type {
  CommentAnchor,
  CommentMessage,
  CommentThread,
} from "./comments/types";
import type { Version } from "./versions/types";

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

export type IBoardCommentPostOptions = {
  sendToAgent?: boolean;
};

export type IBoardCommentEvent = {
  type: "comment.created" | "comment.updated" | "comment.deleted";
};

export type IBoardVersionsApi = {
  list(docId: string): Promise<{ versions: Version[] }>;
  snapshot(docId: string): Promise<void>;
  restore(docId: string, versionId: string): Promise<void>;
};

export type IBoardCommentsApi = {
  loadThreads(
    docId: string,
    includeResolved?: boolean,
  ): Promise<{ threads: CommentThread[] }>;
  createThread(
    docId: string,
    x: number,
    y: number,
    body: string,
    anchor?: CommentAnchor,
    options?: IBoardCommentPostOptions,
  ): Promise<{ thread: CommentThread }>;
  addReply(
    docId: string,
    threadId: string,
    body: string,
    options?: IBoardCommentPostOptions,
  ): Promise<{ message: CommentMessage }>;
  resolveThread(
    docId: string,
    threadId: string,
    resolved: boolean,
  ): Promise<void>;
  deleteThread(docId: string, threadId: string): Promise<void>;
  markThreadRead(docId: string, threadId: string): Promise<void>;
  subscribe?: (
    docId: string,
    onChange: (event: IBoardCommentEvent) => void,
  ) => () => void;
};

export type IBoardFeatures = {
  embedded: boolean;
  agent: boolean;
  comments: boolean;
  commentAgent: boolean;
  externalComments: boolean;
  share: boolean;
  versions: boolean;
  images: boolean;
  account: boolean;
  renameTitle: boolean;
};

export type IBoardRuntime = {
  comments?: IBoardCommentsApi;
  versions?: IBoardVersionsApi;
  initialCommentId?: string;
  features?: Partial<IBoardFeatures>;
};

export const boardFeatures = (runtime?: IBoardRuntime): IBoardFeatures => {
  const embedded = runtime?.features?.embedded === true;
  const defaults: IBoardFeatures = {
    embedded,
    agent: !embedded,
    comments: true,
    commentAgent: false,
    externalComments: false,
    share: !embedded,
    versions: !embedded,
    images: !embedded,
    account: !embedded,
    renameTitle: !embedded,
  };
  return { ...defaults, ...runtime?.features, embedded };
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
