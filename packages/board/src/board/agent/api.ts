import { timeoutSignal } from "../abort";
import type {
  AgentActivity,
  AgentAttachment,
  AgentEvent,
  AgentMessage,
} from "./types";

export async function readError(response: Response, fallback: string) {
  const data = (await response.json().catch(() => ({}))) as {
    error?: unknown;
  };
  if (typeof data.error === "string") return data.error;
  if (data.error && typeof data.error === "object") {
    const issue = (data.error as { issues?: { message?: string }[] })
      .issues?.[0];
    if (issue?.message) return issue.message;
    return JSON.stringify(data.error);
  }
  return fallback;
}

export async function loadHistory(docId: string, before?: number) {
  const query = before ? `?before=${before}&limit=40` : "?limit=40";
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent${query}`,
    { signal: timeoutSignal(15_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not load agent"));
  return (await response.json()) as {
    messages: AgentMessage[];
    nextCursor?: number | null;
    activity?: AgentActivity[];
    events?: AgentEvent[];
  };
}

export async function markApplied(docId: string, messageId: string) {
  await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/messages/${encodeURIComponent(
      messageId,
    )}/applied`,
    { method: "POST" },
  ).catch(() => undefined);
}

export async function compactAgent(docId: string) {
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/compact`,
    { method: "POST", signal: timeoutSignal(30_000) },
  );
  if (!response.ok)
    throw new Error(await readError(response, "Could not compact context"));
}

export async function askAgent(
  docId: string,
  message: string,
  context: string,
  attachments: AgentAttachment[],
) {
  const response = await fetch(`/api/docs/${encodeURIComponent(docId)}/agent`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, context, attachments }),
  });
  if (!response.ok)
    throw new Error(await readError(response, "Agent request failed"));
  const data = (await response.json()) as { message: AgentMessage };
  return data.message;
}

export async function uploadAttachment(docId: string, file: File) {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(
    `/api/docs/${encodeURIComponent(docId)}/agent/attachments`,
    { method: "POST", body: form, signal: timeoutSignal(30_000) },
  );
  if (!response.ok) {
    throw new Error(await readError(response, "Could not upload attachment"));
  }
  return (await response.json()) as { attachment: AgentAttachment };
}

export function attachmentUrl(docId: string | undefined, id: string) {
  return docId
    ? `/api/docs/${encodeURIComponent(docId)}/agent/attachments/${encodeURIComponent(id)}`
    : undefined;
}
