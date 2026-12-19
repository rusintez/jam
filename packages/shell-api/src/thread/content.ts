import type {
  ImageContent,
  TextContent,
  UserMessage,
} from "@earendil-works/pi-ai";
import type { IFilePart, IMessagePart } from "../contracts";
import type { Env } from "../env";
import { FILE_URL_MARKER } from "../files/public-url";
import { getThreadFile } from "../files/store";

type IContent = TextContent | ImageContent;

const VISION_IMAGE_MIMES: Record<string, string> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/webp": "image/webp",
  "image/gif": "image/gif",
};

const MAX_VISION_IMAGE_BYTES = 32 * 1024 * 1024;

const ownedImageRow = async (env: Env, threadId: string, part: IFilePart) => {
  try {
    const row = await getThreadFile(env, part.id);
    if (!row || row.thread_id !== threadId) return null;
    const baseMime = row.mime.split(";")[0]?.trim().toLowerCase() ?? "";
    const mimeType = VISION_IMAGE_MIMES[baseMime];
    if (!mimeType || row.size > MAX_VISION_IMAGE_BYTES) return null;
    return { row, mimeType };
  } catch {
    return null;
  }
};

const imageContent = async (
  env: Env,
  threadId: string,
  part: IFilePart,
): Promise<IContent[] | null> => {
  const owned = await ownedImageRow(env, threadId, part);
  if (!owned) return null;
  return [
    { type: "text", text: `[Attached image: ${owned.row.name}]` },
    {
      type: "image",
      mimeType: owned.mimeType,
      data: `${FILE_URL_MARKER}${owned.row.id}`,
    },
  ];
};

export const contentFromParts = async (
  env: Env,
  threadId: string,
  parts: readonly IMessagePart[],
): Promise<UserMessage["content"]> => {
  const content: IContent[] = [];
  let hasImage = false;
  for (const part of parts) {
    if (part.type === "text") {
      content.push({ type: "text", text: part.text });
    } else if (part.type === "markdown") {
      content.push({ type: "text", text: part.markdown });
    } else if (part.type === "file") {
      const image = await imageContent(env, threadId, part);
      if (image) {
        hasImage = true;
        content.push(...image);
      } else {
        content.push({ type: "text", text: `[File: ${part.name}]` });
      }
    }
  }
  if (!hasImage) {
    return content
      .map(part => (part.type === "text" ? part.text : ""))
      .filter(Boolean)
      .join(" ");
  }
  return content;
};
