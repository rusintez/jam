import { marked } from "marked";
import TurndownService from "turndown";
import { sanitizeHtml } from "./rich-text";

marked.setOptions({ gfm: true, breaks: true });

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
  strongDelimiter: "**",
});

export function markdownToHtml(markdown: string): string {
  return sanitizeHtml(marked.parse(markdown, { async: false }) as string);
}

export function markdownToText(markdown: string): string {
  if (typeof document === "undefined") return markdown;
  const template = document.createElement("template");
  template.innerHTML = markdownToHtml(markdown);
  return (template.content.textContent ?? "").replace(/\u200b/g, "").trim();
}

export function htmlToMarkdown(html: string | undefined): string {
  if (!html) return "";
  return turndown.turndown(html).trim();
}

export function markdownPreview(markdown: string, limit = 120): string {
  const text = markdownToText(markdown).replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}
