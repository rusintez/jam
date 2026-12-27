import type {
  ImageContent,
  TextContent,
  UserMessage,
} from "@earendil-works/pi-ai";
import type { IFilePart, IMessagePart } from "../contracts";
import type { Env } from "../env";
import { bytesToBase64, getThreadFile } from "../files/store";

type IContent = TextContent | ImageContent;

const VISION_IMAGE_MIMES: Record<string, string> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/webp": "image/webp",
  "image/gif": "image/gif",
};

const MAX_VISION_IMAGE_BYTES = 10 * 1024 * 1024;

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
  try {
    const object = await env.BUCKET.get(owned.row.r2_key);
    if (!object) return null;
    const bytes = new Uint8Array(await object.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_VISION_IMAGE_BYTES) {
      return null;
    }
    return [
      { type: "text", text: `[Attached image: ${owned.row.name}]` },
      { type: "image", mimeType: owned.mimeType, data: bytesToBase64(bytes) },
    ];
  } catch {
    return null;
  }
};

/** Inline mention marker the model reads: `@Name [resource:kind id=..]`. */
export const mentionPromptText = (part: {
  kind: string;
  id: string;
  label: string;
}) =>
  part.kind === "user"
    ? `@${part.label} [user:${part.id}]`
    : `@${part.label} [resource:${part.kind} id=${part.id}]`;

export const contentFromParts = async (
  env: Env,
  threadId: string,
  parts: readonly IMessagePart[],
): Promise<UserMessage["content"]> => {
  const content: IContent[] = [];
  let hasImage = false;
  let prevInline = false;
  const pushInline = (text: string) => {
    const last = content[content.length - 1];
    if (prevInline && last && last.type === "text") last.text += text;
    else content.push({ type: "text", text });
    prevInline = true;
  };
  const pushBlock = (text: string) => {
    content.push({ type: "text", text });
    prevInline = false;
  };
  for (const part of parts) {
    if (part.type === "text") {
      pushInline(part.text);
    } else if (part.type === "mention") {
      pushInline(mentionPromptText(part));
    } else if (part.type === "markdown") {
      pushBlock(part.markdown);
    } else if (part.type === "file") {
      const image = await imageContent(env, threadId, part);
      if (image) {
        hasImage = true;
        content.push(...image);
        prevInline = false;
      } else {
        pushBlock(`[File: ${part.name}]`);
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
