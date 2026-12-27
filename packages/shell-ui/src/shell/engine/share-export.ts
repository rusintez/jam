import type {
  IMessagePart,
  IThreadMessage,
  IThreadSummary,
} from "@uikit/shell-api/contracts";

export type IExportBlock = { kind: "text" | "markdown" | "meta"; text: string };

export type IExportMessage = {
  author: string;
  authorKind: IThreadMessage["authorKind"];
  createdAt: number;
  blocks: IExportBlock[];
};

export type IThreadExportDocument = {
  title: string;
  workspaceName: string;
  projectName: string | null;
  exportedAt: number;
  participants: string[];
  messages: IExportMessage[];
};

export const buildThreadExportDocument = (input: {
  thread: IThreadSummary;
  messages: readonly IThreadMessage[];
  workspaceName: string;
  projectName?: string | null;
  exportedAt: number;
}): IThreadExportDocument => {
  const messages = [...input.messages]
    .toSorted((a, b) => a.seq - b.seq || a.createdAt - b.createdAt)
    .map(message => ({
      author: message.authorName,
      authorKind: message.authorKind,
      createdAt: message.createdAt,
      blocks: message.parts.flatMap(partToExportBlocks),
    }))
    .filter(message => message.blocks.length > 0);
  return {
    title: input.thread.title,
    workspaceName: input.workspaceName,
    projectName: input.projectName ?? null,
    exportedAt: input.exportedAt,
    participants: input.thread.collaborators.map(person => person.name),
    messages,
  };
};

const summaryExportBlock = (part: IMessagePart): IExportBlock | null => {
  if (part.type === "mention") return { kind: "text", text: `@${part.label}` };
  if (part.type === "artifact") {
    const link = part.url ? ` (${part.url})` : "";
    return { kind: "text", text: `**Artifact:** ${part.title}${link}` };
  }
  if (part.type === "resource_card") {
    return {
      kind: "text",
      text: `**Resource:** ${part.title} (${part.kind.replace("_", " ")})`,
    };
  }
  if (part.type === "file") {
    return { kind: "text", text: `**File:** ${part.name} (${part.mime})` };
  }
  return null;
};

const partToExportBlocks = (part: IMessagePart): IExportBlock[] => {
  if (part.type === "text") return [{ kind: "text", text: part.text }];
  if (part.type === "markdown") {
    return [{ kind: "markdown", text: part.markdown }];
  }
  if (part.type === "system") return [{ kind: "meta", text: part.text }];
  const block = summaryExportBlock(part);
  return block ? [block] : [];
};

const exportDate = (timestamp: number) => new Date(timestamp).toISOString();

export const threadExportMarkdown = (
  document: IThreadExportDocument,
): string => {
  const meta = [
    `- Workspace: ${document.workspaceName}`,
    ...(document.projectName ? [`- Project: ${document.projectName}`] : []),
    `- Exported: ${exportDate(document.exportedAt)}`,
    ...(document.participants.length
      ? [`- Participants: ${document.participants.join(", ")}`]
      : []),
  ];
  const sections = document.messages.map(message => {
    const blocks = message.blocks
      .map(block => {
        if (block.kind === "meta") return `_${block.text}_`;
        return block.text;
      })
      .join("\n\n");
    return `## ${message.author}\n\n_${exportDate(message.createdAt)}_\n\n${blocks}`;
  });
  return [
    `# ${document.title}`,
    "",
    ...meta,
    "",
    ...sections.join("\n\n").split("\n"),
  ]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd()
    .concat("\n");
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const inlineHtml = (value: string) =>
  escapeHtml(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_]+)__/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(
      /\[([^\]]+)\]\(((?:https?:|mailto:)[^)]+)\)/g,
      '<a href="$2">$1</a>',
    );

const renderListItems = (block: string): string =>
  `<ul>${block
    .trim()
    .split("\n")
    .map(
      line =>
        `<li>${inlineHtml(line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""))}</li>`,
    )
    .join("")}</ul>`;

const renderMarkdownSegment = (segment: string): string =>
  segment
    .replace(/^#{1,6}\s+(.+)$/gm, (_match, title: string) => {
      const hashes = _match.match(/^#+/)?.[0].length ?? 1;
      return `<h${hashes}>${inlineHtml(title)}</h${hashes}>`;
    })
    .replace(
      /(?:^|\n)((?:[-*+]\s+.+(?:\n|$))+)/g,
      (_match, block: string) => `\n\n${renderListItems(block)}\n\n`,
    )
    .split(/\n{2,}/)
    .map(paragraph => {
      const content = paragraph.trim();
      if (!content) return "";
      if (content.startsWith("<h") || content.startsWith("<ul>")) {
        return content;
      }
      return `<p>${inlineHtml(content).replace(/\n/g, "<br>")}</p>`;
    })
    .filter(Boolean)
    .join("\n");

const renderMarkdownBlock = (text: string): string => {
  const parts = text.split(/```[^\n]*\n?/);
  let inCode = false;
  const output: string[] = [];
  for (const part of parts) {
    if (inCode) {
      const code = part.replace(/\n$/, "");
      if (code) output.push(`<pre><code>${escapeHtml(code)}</code></pre>`);
    } else {
      const html = renderMarkdownSegment(part);
      if (html) output.push(html);
    }
    inCode = !inCode;
  }
  return output.join("\n");
};

const blockHtml = (block: IExportBlock) =>
  block.kind === "markdown"
    ? renderMarkdownBlock(block.text)
    : `<p${block.kind === "meta" ? ' class="meta"' : ""}>${inlineHtml(block.text).replace(/\n/g, "<br>")}</p>`;

export const threadExportWordHtml = (
  document: IThreadExportDocument,
): string => {
  const meta = [
    `Workspace: ${document.workspaceName}`,
    ...(document.projectName ? [`Project: ${document.projectName}`] : []),
    `Exported: ${exportDate(document.exportedAt)}`,
    ...(document.participants.length
      ? [`Participants: ${document.participants.join(", ")}`]
      : []),
  ];
  const messages = document.messages
    .map(message => {
      const blocks = message.blocks.map(blockHtml).join("\n");
      return `<section class="message"><h2>${escapeHtml(message.author)}</h2><p class="meta">${escapeHtml(exportDate(message.createdAt))}</p>${blocks}</section>`;
    })
    .join("\n");
  const body = [
    `<h1>${escapeHtml(document.title)}</h1>`,
    `<p class="meta">${meta.map(escapeHtml).join(" · ")}</p>`,
    messages,
  ].join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(document.title)}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#111}h1{font-size:20pt;margin:0 0 8pt}h2{font-size:13pt;margin:18pt 0 4pt}.meta{color:#666;font-size:9pt}pre{font-family:Consolas,monospace;background:#f4f4f4;padding:8pt;white-space:pre-wrap}code{font-family:Consolas,monospace}a{color:#2563eb}section.message{margin-bottom:16pt}</style></head><body>${body}</body></html>`;
};

export const threadExportFileName = (
  document: IThreadExportDocument,
  extension: "md" | "doc" | "pdf",
): string => {
  const slug = document.title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || "thread"}.${extension}`;
};

export const downloadBlob = (fileName: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};
