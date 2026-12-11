export type IAgentAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
};

export const isAgentAttachment = (
  value: unknown,
): value is IAgentAttachment => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.mime === "string" &&
    typeof item.size === "number" &&
    Number.isFinite(item.size)
  );
};

export const SAFE_INLINE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

export const attachmentFilename = (name: string | undefined) =>
  (name || "attachment")
    .replace(/[\\\r\n"]/g, "_")
    .replace(/[^\x20-\x7e]/g, "_")
    .slice(0, 200);
