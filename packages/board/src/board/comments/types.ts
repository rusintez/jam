export type CommentAuthor = {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

export type CommentMessage = {
  id: string;
  body: string;
  createdAt: number;
  author: CommentAuthor;
};

export type CommentThread = {
  id: string;
  x: number;
  y: number;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  resolvedAt: number | null;
  objectId: string | null;
  offsetX: number | null;
  offsetY: number | null;
  unread: boolean;
  messages: CommentMessage[];
};

export type CommentUser = CommentAuthor;

export type CommentAnchor = {
  objectId?: string;
  offsetX?: number;
  offsetY?: number;
};
