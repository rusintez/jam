import type { IArtifactComment } from "../contracts";

export const pushInboxPath = (workspaceId: string) =>
  `/a/${encodeURIComponent(workspaceId)}/inbox`;

export const pushThreadPath = (workspaceId: string, threadId: string) =>
  `/a/${encodeURIComponent(workspaceId)}/threads/${encodeURIComponent(threadId)}`;

export const pushBoardCommentPath = (input: {
  workspaceId: string;
  threadId: string;
  boardId: string;
  commentThreadId: string;
}) => {
  const params = new URLSearchParams();
  params.set("board", input.boardId);
  params.set("comment", input.commentThreadId);
  return `${pushThreadPath(input.workspaceId, input.threadId)}?${params.toString()}`;
};

export const pushArtifactCommentPath = (input: {
  workspaceId: string;
  threadId: string;
  artifactId: string;
  comment: Pick<IArtifactComment, "id" | "versionId">;
}) => {
  const params = new URLSearchParams();
  params.set("studio", "1");
  params.set("artifact", input.artifactId);
  if (input.comment.versionId) {
    params.set("studioVersion", input.comment.versionId);
  }
  params.set("comment", input.comment.id);
  return `${pushThreadPath(input.workspaceId, input.threadId)}?${params.toString()}`;
};
