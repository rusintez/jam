import type { IBoardSnapshot } from "@uikit/protocol";
import type { IAgentAttachment } from "../attachments";
import type { Env } from "../env";
import { storeGeneratedImage } from "./assets";
import { requestInteraction, type IImageGenRequestOptions } from "./client";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_SIZE,
  IMAGE_GEN_MODEL,
} from "./config";
import { ImageGenError } from "./errors";
import type { IImageGenInput } from "./input";
import { resolveReferences } from "./references";
import { buildInteractionBody } from "./request";
import { parseInteractionResponse } from "./response";
import type { IGeneratedImage, IImageGenResult, IStoredImage } from "./types";

export type IImageGenServiceOptions = IImageGenRequestOptions & {
  attachments?: readonly IAgentAttachment[];
};

const storeImages = async (
  env: Env,
  docId: string,
  model: string,
  interactionId: string | undefined,
  images: readonly IGeneratedImage[],
) => {
  const stored: IStoredImage[] = [];
  for (const image of images) {
    stored.push(
      await storeGeneratedImage(env.BUCKET, docId, image, {
        model,
        interactionId,
      }),
    );
  }
  return stored;
};

export const generateImage = async (
  env: Env,
  docId: string,
  input: IImageGenInput,
  board: IBoardSnapshot | null,
  options: IImageGenServiceOptions = {},
): Promise<IImageGenResult> => {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ImageGenError(
      "not_configured",
      "Image generation is not configured (missing GEMINI_API_KEY).",
      503,
    );
  }
  const references = await resolveReferences(env, docId, board, {
    boardIds: input.referenceIds,
    attachmentIds: input.referenceAttachmentIds,
    attachments: options.attachments,
  });
  const model = env.GEMINI_IMAGE_MODEL?.trim() || IMAGE_GEN_MODEL;
  const body = buildInteractionBody(
    {
      prompt: input.prompt,
      aspectRatio: input.aspectRatio ?? DEFAULT_ASPECT_RATIO,
      imageSize: input.imageSize ?? DEFAULT_IMAGE_SIZE,
      transparent: input.transparent,
      mimeType: input.mimeType,
      thinkingLevel: input.thinkingLevel,
      references,
    },
    model,
  );
  const json = await requestInteraction(apiKey, body, options);
  const parsed = parseInteractionResponse(json);
  const images = await storeImages(
    env,
    docId,
    model,
    parsed.interactionId,
    parsed.images,
  );
  return {
    model,
    interactionId: parsed.interactionId,
    text: parsed.text,
    images,
  };
};
