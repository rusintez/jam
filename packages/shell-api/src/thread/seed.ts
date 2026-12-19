import {
  AGENT_AUTHOR_NAME,
  AGENT_AUTHOR_USER_ID,
  type IThreadMessage,
} from "../contracts";
import type { IThreadRow } from "../db/rows";

const seedKind = (
  thread: IThreadRow,
  imported: boolean,
): IThreadMessage["authorKind"] => {
  if (thread.kind === "cos") return "agent";
  return imported ? "imported" : "agent";
};

const seedPart = (
  imported: boolean,
  summary: string,
): IThreadMessage["parts"][number] =>
  imported
    ? { type: "text", text: summary }
    : { type: "markdown", markdown: summary };

export const seedDraft = (
  thread: IThreadRow,
  imported: boolean,
): Omit<IThreadMessage, "seq"> => {
  const kind = seedKind(thread, imported);
  const summary = thread.last_summary ?? "";
  const authorName =
    thread.last_author_name ??
    (kind === "imported" ? "Imported" : AGENT_AUTHOR_NAME);
  return {
    id: `seed-${thread.id}`,
    threadId: thread.id,
    authorKind: kind,
    authorId: kind === "imported" ? "imported" : AGENT_AUTHOR_USER_ID,
    authorName,
    parts: [seedPart(imported, summary)],
    runId: null,
    createdAt: thread.last_message_at ?? thread.created_at,
  };
};
