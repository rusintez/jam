import type { IBoardSnapshot } from "@uikit/protocol";
import type { Env } from "../env";
import { attachmentFilename, type IAgentAttachment } from "../attachments";

type PromptPart =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

type PromptBody = {
  message?: string;
  context?: string;
  attachments?: IAgentAttachment[];
};

export function requestText(context: string, message: string, suffix: string) {
  return `Board wire:\n${context}\n\nDelta rule: only rows present in d.o or d.e are changes. Absent objects and connectors are unchanged. Empty arrays mean no changes of that kind, never deletion; "-" means deletion.\n\nUser request:\n${message}${suffix}`;
}

export function withBoardContext(boardWire: string, task: string) {
  return boardWire ? `Board wire:\n${boardWire}\n\nTask:\n${task}` : task;
}

export function fallbackText(reason: string | undefined, actionCount: number) {
  if (actionCount) {
    return `Edited the board with ${actionCount} change${actionCount === 1 ? "" : "s"}.`;
  }
  if (reason === "no_model") {
    return "The model was unavailable for that turn. Please try again.";
  }
  if (reason === "turn_limit") {
    return "The agent hit its tool-round limit. Try a narrower request, or ask it to continue.";
  }
  return reason
    ? `The agent stopped before answering: ${reason}.`
    : "The agent did not return a response. Please try again.";
}

export function suggestionContext(
  board: IBoardSnapshot | null,
  selected: string[],
) {
  const objects = board
    ? board.doc.order.slice(0, 12).flatMap(id => {
        const object = board.doc.objects[id];
        return object
          ? [{ id, kind: object.kind, text: object.text.slice(0, 160) }]
          : [];
      })
    : [];
  return JSON.stringify({
    title: board?.doc.title ?? "Untitled board",
    selected,
    objects,
  });
}

export function toolText(output: unknown) {
  if (!Array.isArray(output)) return "";
  return output
    .filter(part => part && typeof part === "object" && "text" in part)
    .map(part => String((part as { text?: unknown }).text ?? ""))
    .join("\n")
    .slice(0, 4_000);
}

export async function buildPromptInput(
  workspaces: Env["WORKSPACES"],
  docId: string,
  text: string,
  attachments: IAgentAttachment[],
): Promise<string | PromptPart[]> {
  if (!attachments.length) return text;
  const parts: PromptPart[] = [{ type: "text", text }];
  const imageAttachments = attachments.filter(attachment =>
    attachment.mime.startsWith("image/"),
  );
  if (imageAttachments.length) {
    const ids = imageAttachments
      .map(
        attachment =>
          `${attachment.id} (${attachmentFilename(attachment.name)}, ${attachment.mime})`,
      )
      .join("; ");
    parts.push({
      type: "text",
      text: `Attached image IDs (pass as referenceAttachmentIds to generate_image to edit them): ${ids}`,
    });
  }
  for (const attachment of attachments.slice(0, 5)) {
    const object = await workspaces.get(`agent/${docId}/${attachment.id}`);
    if (!object) continue;
    if (attachment.mime.startsWith("image/")) {
      const bytes = new Uint8Array(await object.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      parts.push({
        type: "image",
        data: btoa(binary),
        mimeType: attachment.mime,
      });
    } else {
      const body = await object.text();
      parts.push({
        type: "text",
        text: `Attached file ${attachment.name}:\n${body.slice(0, 20_000)}`,
      });
    }
  }
  return parts.length > 1 ? parts : text;
}

export function parsePromptInput(body: PromptBody | null) {
  if (!body) {
    return Response.json({ error: "Message is required" }, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const context = typeof body.context === "string" ? body.context : "{}";
  if (!message) {
    return Response.json({ error: "Message is required" }, { status: 400 });
  }
  if (message.length > 32_000 || context.length > 100_000) {
    return Response.json({ error: "Prompt is too large" }, { status: 413 });
  }
  return {
    message,
    context,
    attachments: Array.isArray(body.attachments)
      ? body.attachments.slice(0, 5)
      : [],
  };
}
