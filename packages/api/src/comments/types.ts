export type CommentRow = {
  thread_id: string;
  x: number;
  y: number;
  thread_created_at: number;
  thread_updated_at: number;
  thread_created_by: string;
  thread_resolved_at: number | null;
  thread_object_id: string | null;
  thread_offset_x: number | null;
  thread_offset_y: number | null;
  thread_read_at: number | null;
  message_id: string;
  body: string;
  message_created_at: number;
  author_id: string;
  author_email: string;
  author_name: string | null;
  author_picture: string | null;
};

export type CommentThreadPayload = {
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
  messages: {
    id: string;
    body: string;
    createdAt: number;
    author: {
      id: string;
      email: string;
      name: string | null;
      picture: string | null;
    };
  }[];
};
