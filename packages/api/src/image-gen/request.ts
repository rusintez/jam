import { IMAGE_GEN_MODEL, type RequestMimeType } from "./config";
import { ImageGenError } from "./errors";
import type { IInteractionInput } from "./types";

const DEFAULT_MIME_BY_SIZE = (size: string): RequestMimeType =>
  size === "4K" || size === "8K" ? "image/jpeg" : "image/png";

export const resolveMimeType = (input: IInteractionInput): RequestMimeType => {
  if (input.transparent && input.mimeType === "image/jpeg") {
    throw new ImageGenError(
      "invalid_input",
      "Transparent images require image/png.",
      400,
    );
  }
  if (input.transparent) return "image/png";
  return input.mimeType ?? DEFAULT_MIME_BY_SIZE(input.imageSize);
};

const interactionInput = (input: IInteractionInput) => {
  const references = input.references ?? [];
  if (!references.length) return input.prompt;
  return [
    {
      type: "user_input",
      content: [
        { type: "text", text: input.prompt },
        ...references.map(reference => ({
          type: "image",
          mime_type: reference.mimeType,
          data: reference.data,
        })),
      ],
    },
  ];
};

const responseFormat = (input: IInteractionInput) => ({
  type: "image",
  aspect_ratio: input.aspectRatio,
  image_size: input.imageSize,
  mime_type: resolveMimeType(input),
  ...(input.transparent ? { background: "transparent" } : {}),
});

const validateOutputLimits = (input: IInteractionInput) => {
  const large = input.imageSize === "4K" || input.imageSize === "8K";
  if (large && resolveMimeType(input) === "image/png") {
    throw new ImageGenError(
      "invalid_input",
      "PNG output is limited to 1K or 2K to stay within inline response limits. Use image/jpeg for 4K/8K.",
      400,
    );
  }
};

export const buildInteractionBody = (
  input: IInteractionInput,
  model = IMAGE_GEN_MODEL,
) => {
  validateOutputLimits(input);
  return {
    model,
    input: interactionInput(input),
    response_format: responseFormat(input),
    ...(input.thinkingLevel
      ? { generation_config: { thinking_level: input.thinkingLevel } }
      : {}),
  };
};
