import type { IMessagePart, IThreadMessage } from "@uikit/shell-api/contracts";

export type ICreateOptimisticMessageInput = {
  threadId: string;
  clientMutationId: string;
  parts: IMessagePart[];
  authorId: string;
  authorName: string;
  authorPicture?: string | null;
  seq: number;
  now: number;
};

export const createOptimisticMessage = (
  input: ICreateOptimisticMessageInput,
): IThreadMessage => ({
  id: `local:${input.clientMutationId}`,
  threadId: input.threadId,
  seq: input.seq,
  authorKind: "user",
  authorId: input.authorId,
  authorName: input.authorName,
  authorPicture: input.authorPicture,
  parts: input.parts,
  runId: null,
  clientMutationId: input.clientMutationId,
  createdAt: input.now,
});

const sameMessage = (a: IThreadMessage, b: IThreadMessage) => {
  if (a.id === b.id) return true;
  return Boolean(
    a.clientMutationId &&
    b.clientMutationId &&
    a.clientMutationId === b.clientMutationId,
  );
};

export const upsertMessage = (
  messages: readonly IThreadMessage[],
  message: IThreadMessage,
): IThreadMessage[] =>
  [
    ...messages.filter(existing => !sameMessage(existing, message)),
    message,
  ].toSorted((a, b) => a.seq - b.seq || a.createdAt - b.createdAt);

export const nextMessageSeq = (messages: readonly IThreadMessage[]) =>
  messages.reduce((max, message) => Math.max(max, message.seq), 0) + 1;

export const isSystemNotice = (message: IThreadMessage) =>
  message.authorKind === "system" &&
  message.parts.some(part => part.type === "system");
