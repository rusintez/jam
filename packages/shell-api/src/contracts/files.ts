import { z } from "zod";

export const zFilePart = z.object({
  type: z.literal("file"),
  id: z.string().min(1),
  name: z.string().min(1),
  mime: z.string().min(1),
  size: z.number().int().nonnegative(),
});
export type IFilePart = z.infer<typeof zFilePart>;

export const zThreadFile = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  mime: z.string().min(1),
  size: z.number().int().nonnegative(),
  url: z.string().min(1),
});
export type IThreadFile = z.infer<typeof zThreadFile>;

export const zUploadFileResult = z.object({
  file: zFilePart,
  messageId: z.string().min(1),
  seq: z.number().int().nonnegative(),
});
export type IUploadFileResult = z.infer<typeof zUploadFileResult>;

export const zFileArtifactResult = z.object({
  artifactId: z.string().min(1),
  versionId: z.string().min(1),
  title: z.string().min(1),
});
export type IFileArtifactResult = z.infer<typeof zFileArtifactResult>;
