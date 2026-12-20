import { summaryLine } from "../db/rows";

const isTableSeparator = (line: string): boolean =>
  line.includes("|") && line.includes("-") && /^[\s|:-]+$/.test(line);

const stripMarkdownLine = (line: string): string => {
  const trimmed = line.trim();
  if (!trimmed) return "";
  if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) return "";
  if (/^\[[^\]]+\]:\s+\S+.*$/.test(trimmed)) return "";
  if (isTableSeparator(trimmed)) return "";
  let next = trimmed
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:>\s?)+/, "")
    .replace(/^(?:[-*+]|\d+[.)])\s+/, "")
    .replace(/^\[[ xX]\]\s+/, "");
  if (next.startsWith("|") && next.endsWith("|")) {
    next = next
      .slice(1, -1)
      .split("|")
      .map(cell => cell.trim())
      .join(" ");
  }
  return next;
};

const stripInlineMarkdown = (text: string): string =>
  text
    .replace(/`+([^`]*)`+/g, "$1")
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/gm, "$1$2")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/~~([^~\n]+)~~/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1");

export const markdownToPlainText = (value: string): string => {
  const fencedFree = value
    .replace(/\r\n?/g, "\n")
    .replace(/```[^\n]*\n?([\s\S]*?)```/g, "$1")
    .replace(/~~~[^\n]*\n?([\s\S]*?)~~~/g, "$1");
  const htmlFree = fencedFree
    .replace(/<((?:https?|mailto):[^>]+)>/gi, "$1")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?[a-z][^>]*>/gi, " ");
  const mediaFree = htmlFree
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1");
  const lines = mediaFree.split("\n").map(stripMarkdownLine).filter(Boolean);
  return stripInlineMarkdown(lines.join("\n")).replace(/\s+/g, " ").trim();
};

export const plainNotificationText = (
  value: string,
  maxLength?: number,
): string => {
  const plain = markdownToPlainText(value);
  return maxLength === undefined ? plain : summaryLine(plain, maxLength);
};

export const sanitizePushPayload = (
  payload: Record<string, unknown>,
): Record<string, unknown> => {
  const next = { ...payload };
  if (typeof payload.title === "string") {
    next.title = plainNotificationText(payload.title);
  }
  if (typeof payload.body === "string") {
    next.body = plainNotificationText(payload.body, 160);
  }
  return next;
};
