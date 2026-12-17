export type IMarkdownAlign = "left" | "center" | "right" | null;

export type IMarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "bullet"; marker: string; text: string; checked?: boolean }
  | { type: "blockquote"; text: string }
  | { type: "hr" }
  | { type: "code"; lang: string; code: string }
  | {
      type: "table";
      headers: string[];
      alignments: IMarkdownAlign[];
      rows: string[][];
    };

const FENCE_RE = /^\s*(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const HEADING_RE = /^(#{1,4})\s+(.+)$/;
const BULLET_RE = /^\s*[-*+]\s+(.+)$/;
const ORDERED_RE = /^\s*(\d+)[.)]\s+(.+)$/;
const BLOCKQUOTE_RE = /^\s*>\s?(.*)$/;
const HR_RE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;

const splitTableRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map(cell => cell.trim().replace(/\\\|/g, "|"));

const alignmentOf = (cell: string): IMarkdownAlign => {
  const starts = cell.startsWith(":");
  const ends = cell.endsWith(":");
  if (starts && ends) return "center";
  if (ends) return "right";
  if (starts) return "left";
  return null;
};

type IParsed<T> = { block: T; next: number };

const lineAt = (lines: string[], index: number) => lines[index] ?? "";

const findFenceEnd = (lines: string[], start: number, marker: string) => {
  const close = new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`);
  let index = start;
  while (index < lines.length && !close.test(lineAt(lines, index))) {
    index += 1;
  }
  return index;
};

const parseFence = (
  lines: string[],
  start: number,
): IParsed<IMarkdownBlock> | null => {
  const match = FENCE_RE.exec(lineAt(lines, start));
  if (!match) return null;
  const marker = match[1] ?? "```";
  const end = findFenceEnd(lines, start + 1, marker);
  return {
    block: {
      type: "code",
      lang: (match[2] ?? "").trim().toLowerCase(),
      code: lines.slice(start + 1, end).join("\n"),
    },
    next: Math.min(lines.length, end + 1),
  };
};

const collectTableRows = (lines: string[], start: number, width: number) => {
  const rows: string[][] = [];
  let index = start;
  while (index < lines.length) {
    const line = lineAt(lines, index);
    if (!line.includes("|") || !line.trim()) break;
    const cells = splitTableRow(line);
    rows.push(
      Array.from({ length: width }, (_, cellIndex) => cells[cellIndex] ?? ""),
    );
    index += 1;
  }
  return rows;
};

const parseTable = (
  lines: string[],
  start: number,
): IParsed<IMarkdownBlock> | null => {
  const headerLine = lineAt(lines, start);
  const separator = lineAt(lines, start + 1);
  if (!headerLine.includes("|") || !TABLE_SEP_RE.test(separator)) return null;
  const headers = splitTableRow(headerLine);
  const alignments = splitTableRow(separator).map(alignmentOf);
  if (!headers.length || alignments.length !== headers.length) return null;
  const rows = collectTableRows(lines, start + 2, headers.length);
  return {
    block: { type: "table", headers, alignments, rows },
    next: start + 2 + rows.length,
  };
};

const headingBlock = (line: string): IMarkdownBlock | null => {
  const match = HEADING_RE.exec(line);
  if (!match) return null;
  const level = Math.min(4, match[1]?.length ?? 1) as 1 | 2 | 3 | 4;
  return { type: "heading", level, text: match[2] ?? "" };
};

const taskBlock = (line: string): IMarkdownBlock | null => {
  const match = /^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/.exec(line);
  if (!match) return null;
  const checked = match[1]?.toLowerCase() === "x";
  return {
    type: "bullet",
    marker: checked ? "☑" : "☐",
    text: match[2] ?? "",
    checked,
  };
};

const bulletBlock = (line: string): IMarkdownBlock | null => {
  const match = BULLET_RE.exec(line);
  return match ? { type: "bullet", marker: "•", text: match[1] ?? "" } : null;
};

const orderedBlock = (line: string): IMarkdownBlock | null => {
  const match = ORDERED_RE.exec(line);
  if (!match) return null;
  return {
    type: "bullet",
    marker: `${match[1] ?? "1"}.`,
    text: match[2] ?? "",
  };
};

const quoteBlock = (line: string): IMarkdownBlock | null => {
  const match = BLOCKQUOTE_RE.exec(line);
  return match ? { type: "blockquote", text: match[1] ?? "" } : null;
};

const parseSingleLine = (line: string): IMarkdownBlock | null => {
  if (HR_RE.test(line)) return { type: "hr" };
  return (
    headingBlock(line) ??
    quoteBlock(line) ??
    taskBlock(line) ??
    bulletBlock(line) ??
    orderedBlock(line)
  );
};
const isBlockStart = (lines: string[], index: number) => {
  const line = lineAt(lines, index);
  if (!line.trim()) return true;
  if (parseFence(lines, index) || parseTable(lines, index)) return true;
  return Boolean(parseSingleLine(line));
};

const parseParagraph = (
  lines: string[],
  start: number,
): IParsed<IMarkdownBlock> => {
  const parts: string[] = [];
  let index = start;
  while (index < lines.length && !isBlockStart(lines, index)) {
    parts.push(lineAt(lines, index).trim());
    index += 1;
  }
  return {
    block: { type: "paragraph", text: parts.join(" ") },
    next: Math.max(index, start + 1),
  };
};

export const parseMarkdown = (markdown: string): IMarkdownBlock[] => {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: IMarkdownBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const fence = parseFence(lines, index);
    if (fence) {
      blocks.push(fence.block);
      index = fence.next;
      continue;
    }
    const table = parseTable(lines, index);
    if (table) {
      blocks.push(table.block);
      index = table.next;
      continue;
    }
    const line = lineAt(lines, index);
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const single = parseSingleLine(line);
    if (single) {
      blocks.push(single);
      index += 1;
      continue;
    }
    const paragraph = parseParagraph(lines, index);
    blocks.push(paragraph.block);
    index = paragraph.next;
  }
  return blocks;
};
