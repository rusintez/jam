import { z } from "zod";
import {
  ASPECT_RATIOS,
  IMAGE_MIME_TYPES,
  IMAGE_SIZES,
  MAX_REFERENCE_IMAGES,
  THINKING_LEVELS,
} from "./config";

export const zImageGenInput = z.object({
  prompt: z.string().trim().min(1).max(4_000),
  x: z.number().finite(),
  y: z.number().finite(),
  alt: z.string().max(300).optional(),
  width: z.number().finite().positive().max(4_000).optional(),
  height: z.number().finite().positive().max(4_000).optional(),
  aspectRatio: z.enum(ASPECT_RATIOS).optional(),
  imageSize: z.enum(IMAGE_SIZES).optional(),
  transparent: z.boolean().optional(),
  mimeType: z.enum(IMAGE_MIME_TYPES).optional(),
  thinkingLevel: z.enum(THINKING_LEVELS).optional(),
  referenceIds: z
    .array(z.string().min(1).max(120))
    .max(MAX_REFERENCE_IMAGES)
    .optional(),
  referenceAttachmentIds: z.array(z.string().min(1).max(120)).max(5).optional(),
});

export type IImageGenInput = z.infer<typeof zImageGenInput>;

export type IParsedImageGenInput =
  | { input: IImageGenInput; error?: undefined }
  | { input?: undefined; error: string };

export const parseImageGenInput = (args: unknown): IParsedImageGenInput => {
  const parsed = zImageGenInput.safeParse(args);
  if (parsed.success) return { input: parsed.data };
  const issues = parsed.error.issues
    .map(issue => `${issue.path.join(".") || "request"}: ${issue.message}`)
    .join("; ");
  return { error: issues || "Invalid image generation arguments." };
};
