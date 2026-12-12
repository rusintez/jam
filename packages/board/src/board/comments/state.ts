import type { CommentMessage, CommentThread } from "./types";

export const appendReply = (
  threads: CommentThread[],
  threadId: string,
  message: CommentMessage,
) =>
  threads.map(thread =>
    thread.id === threadId
      ? {
          ...thread,
          updatedAt: message.createdAt,
          unread: false,
          messages: [...thread.messages, message],
        }
      : thread,
  );
