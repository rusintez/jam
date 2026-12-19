import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import { zArtifactType, type IArtifactType } from "../contracts";

export type IArtifactToolDeps = {
  publish: (args: {
    artifactId?: string;
    title?: string;
    path?: string;
    entry?: string;
    kind?: IArtifactType;
  }) => Promise<{
    artifactId: string;
    versionId: string;
    title: string;
    kind: IArtifactType;
    previewUrl: string;
    fileCount: number;
    updated: boolean;
  }>;
  resolveComment: (commentId: string) => Promise<boolean>;
};

const schemaOf = (shape: z.ZodRawShape) =>
  z.toJSONSchema(z.object(shape), { io: "input" }) as object;

const errorResult = (prefix: string, error: unknown) => ({
  isError: true,
  output: [
    {
      type: "text" as const,
      text: `${prefix}: ${error instanceof Error ? error.message : "unknown error"}`,
    },
  ],
});

const publishTool = (deps: IArtifactToolDeps): ToolRegistration => ({
  name: "publish_artifact",
  description:
    "Publish a website or static artifact from a sandbox directory (default /workspace/site) as a live preview. Requires an index.html entry file (or pass entry). Creates a new artifact, or a new version when artifactId is given (or when the title matches an existing artifact in this thread). Pass kind to classify the deliverable for Drive: site (website, landing page, web app), deck (slide deck, presentation), doc (document, brief, report, spec), design (visual design, mockup, prototype), board (mood board), or other. If omitted, kind is inferred from the title, path and HTML. Returns artifactId, versionId, kind, and a preview URL. The preview opens in Studio for the requester.",
  parameters: schemaOf({
    artifactId: z.string().min(1).optional(),
    title: z.string().trim().min(1).max(160).optional(),
    path: z.string().trim().min(1).optional(),
    entry: z.string().trim().min(1).optional(),
    kind: zArtifactType.optional(),
  }),
  replay: "unsafe",
  execute: async (args: Record<string, unknown>) => {
    try {
      const parsed = z
        .object({
          artifactId: z.string().min(1).optional(),
          title: z.string().trim().min(1).max(160).optional(),
          path: z.string().trim().min(1).optional(),
          entry: z.string().trim().min(1).optional(),
          kind: zArtifactType.optional(),
        })
        .parse(args);
      const result = await deps.publish(parsed);
      return {
        output: [
          {
            type: "text" as const,
            text: `Published "${result.title}" (${result.kind}, artifactId ${result.artifactId}, versionId ${result.versionId}, ${result.fileCount} files${result.updated ? ", updated" : ", created"}). Preview: ${result.previewUrl}`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not publish artifact", error);
    }
  },
});

const resolveCommentTool = (deps: IArtifactToolDeps): ToolRegistration => ({
  name: "resolve_artifact_comment",
  description:
    "Mark an open artifact comment in this thread as resolved after addressing it in a new published version.",
  parameters: schemaOf({ commentId: z.string().trim().min(1) }),
  replay: "unsafe",
  execute: async (args: Record<string, unknown>) => {
    try {
      const commentId = z.string().trim().min(1).parse(args.commentId);
      const ok = await deps.resolveComment(commentId);
      return {
        isError: !ok,
        output: [
          {
            type: "text" as const,
            text: ok
              ? `Resolved comment ${commentId}.`
              : `Comment ${commentId} was not found in this thread.`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not resolve comment", error);
    }
  },
});

export const createArtifactToolRegistrations = (
  deps: IArtifactToolDeps,
): ToolRegistration[] => [publishTool(deps), resolveCommentTool(deps)];
