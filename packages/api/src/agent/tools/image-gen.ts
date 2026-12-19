import type { IAgentAction, IBoardSnapshot } from "@uikit/protocol";
import type { IAgentAttachment } from "../../attachments";
import type { Env } from "../../env";
import {
  fitDisplaySize,
  generateImage,
  ImageGenError,
  parseImageGenInput,
  type IImageGenInput,
  type IStoredImage,
} from "../../image-gen";
import { imageAction } from "./images";
import type { IToolResult } from "./result";

const errorResult = (text: string): IToolResult => ({
  output: [{ type: "text", text }],
  isError: true,
});

const defaultAlt = (input: IImageGenInput) => {
  const text = input.prompt.replace(/\s+/g, " ").trim();
  return `Generated image: ${text.slice(0, 180)}`;
};

const actionsFor = (
  images: readonly IStoredImage[],
  input: IImageGenInput,
): IAgentAction[] =>
  images.map((image, index) => {
    const size = fitDisplaySize(
      image.width,
      image.height,
      input.width,
      input.height,
    );
    return imageAction(
      {
        alt: input.alt ?? defaultAlt(input),
        x: input.x + index * (size.width + 20),
        y: input.y,
        width: size.width,
        height: size.height,
      },
      image.url,
    );
  });

const resultText = (images: readonly IStoredImage[], input: IImageGenInput) => {
  const sizes = images
    .map(image => `${image.width}x${image.height} ${image.mimeType}`)
    .join(", ");
  const count = images.length;
  return `Generated ${count} image${count === 1 ? "" : "s"} (${sizes}) and added ${count === 1 ? "it" : "them"} at (${input.x}, ${input.y}).`;
};

export const generateImageResult = async (
  env: Env,
  docId: string | null,
  canEdit: boolean,
  args: unknown,
  board: IBoardSnapshot | null,
  attachments: readonly IAgentAttachment[] = [],
): Promise<{ result: IToolResult; actions: IAgentAction[] }> => {
  if (!canEdit) {
    return {
      result: errorResult("Only board editors can generate images."),
      actions: [],
    };
  }
  if (!docId) {
    return { result: errorResult("Board id is missing."), actions: [] };
  }
  const parsed = parseImageGenInput(args);
  if (!parsed.input) {
    return { result: errorResult(parsed.error), actions: [] };
  }
  try {
    const generated = await generateImage(env, docId, parsed.input, board, {
      attachments,
    });
    return {
      result: {
        output: [
          { type: "text", text: resultText(generated.images, parsed.input) },
        ],
      },
      actions: actionsFor(generated.images, parsed.input),
    };
  } catch (error) {
    if (error instanceof ImageGenError) {
      return { result: errorResult(error.message), actions: [] };
    }
    return {
      result: errorResult("Image generation failed. Try again."),
      actions: [],
    };
  }
};
