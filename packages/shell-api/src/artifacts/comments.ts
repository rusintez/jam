import type { IArtifactComment } from "../contracts";
import type { Env } from "../env";
import { notifyArtifactComment } from "../push/store";
import { listArtifactComments } from "./store";

export const announceArtifactComment = async (
  env: Env,
  input: {
    type: "artifact.comment.created" | "artifact.comment.updated";
    workspaceId: string;
    threadId: string;
    artifactId: string;
    artifactTitle: string;
    comment: IArtifactComment;
  },
) => {
  try {
    const stub = env.THREAD.get(
      env.THREAD.idFromName(`thread:${input.threadId}`),
    );
    await stub.fetch("https://thread.internal/events", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-shell-thread-id": input.threadId,
      },
      body: JSON.stringify({ type: input.type, comment: input.comment }),
    });
  } catch (error) {
    console.error("thread comment broadcast failed", error);
  }
  if (input.type === "artifact.comment.created") {
    await notifyArtifactComment(env, {
      workspaceId: input.workspaceId,
      threadId: input.threadId,
      artifactId: input.artifactId,
      artifactTitle: input.artifactTitle,
      comment: input.comment,
    }).catch(error => console.error("comment push failed", error));
  }
};

export const loadThreadOpenComments = async (env: Env, threadId: string) => {
  const artifacts = await env.DB.prepare(
    `SELECT a.id, a.title, a.kind FROM artifacts a
     WHERE a.thread_id = ? ORDER BY a.updated_at DESC`,
  )
    .bind(threadId)
    .all<{ id: string; title: string; kind: string }>();
  const result: Array<{
    artifactId: string;
    artifactTitle: string;
    kind: string;
    comments: Array<{
      id: string;
      body: string;
      anchorX?: number;
      anchorY?: number;
      selector?: string;
    }>;
  }> = [];
  for (const artifact of artifacts.results) {
    const comments = (await listArtifactComments(env, artifact.id)).filter(
      comment => comment.status === "open",
    );
    if (comments.length === 0) continue;
    result.push({
      artifactId: artifact.id,
      artifactTitle: artifact.title,
      kind: artifact.kind,
      comments: comments.map(comment => ({
        id: comment.id,
        body: comment.body,
        anchorX: comment.anchor.x,
        anchorY: comment.anchor.y,
        selector: comment.anchor.selector,
      })),
    });
  }
  return result;
};

export const renderArtifactCommentsPrompt = (
  groups: Awaited<ReturnType<typeof loadThreadOpenComments>>,
) => {
  if (groups.length === 0) return undefined;
  const lines: string[] = [
    "## Open artifact comments in this thread",
    "Review these comments, update the relevant artifact with publish_artifact (pass its artifactId), then resolve comments with resolve_artifact_comment when addressed.",
  ];
  for (const group of groups) {
    lines.push(
      `\n### Artifact ${group.artifactId} "${group.artifactTitle}" (${group.kind})`,
    );
    for (const comment of group.comments) {
      const where =
        comment.anchorX !== undefined && comment.anchorY !== undefined
          ? ` at (${comment.anchorX}%, ${comment.anchorY}%)`
          : comment.selector
            ? ` at selector ${comment.selector}`
            : "";
      lines.push(`- [${comment.id}]${where}: ${comment.body}`);
    }
  }
  return lines.join("\n");
};
