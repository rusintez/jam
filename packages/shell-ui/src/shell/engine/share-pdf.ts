import type { IThreadExportDocument } from "./share-export";
import type { IArtifactTextSection } from "./share-artifact";

type IPdfLine = {
  text: string;
  size: number;
  bold?: boolean;
  spaceBefore?: number;
  pageBreakBefore?: boolean;
};

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN_X = 50;
const MARGIN_TOP = 792;
const MARGIN_BOTTOM = 50;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const asciiPdfText = (value: string) =>
  value
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/→/g, "->")
    .replace(/[^\x20-\x7e]/g, "?");

const escapePdfString = (value: string) =>
  asciiPdfText(value)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");

const splitPdfWords = (text: string, maxChars: number): string[] =>
  asciiPdfText(text)
    .split(/\s+/)
    .filter(Boolean)
    .flatMap(word => {
      if (word.length <= maxChars) return [word];
      return word.match(new RegExp(`.{1,${maxChars}}`, "g")) ?? [word];
    });

const wrapPdfLine = (text: string, size: number): string[] => {
  const maxChars = Math.max(20, Math.floor(CONTENT_WIDTH / (size * 0.52)));
  const words = splitPdfWords(text, maxChars);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
};

const documentMetaLine = (document: IThreadExportDocument) =>
  [
    `Workspace: ${document.workspaceName}`,
    ...(document.projectName ? [`Project: ${document.projectName}`] : []),
    `Exported: ${new Date(document.exportedAt).toISOString()}`,
    ...(document.participants.length
      ? [`Participants: ${document.participants.join(", ")}`]
      : []),
  ].join(" | ");

const blockPdfLines = (
  block: IThreadExportDocument["messages"][number]["blocks"][number],
): IPdfLine[] => {
  const text = block.kind === "meta" ? `[${block.text}]` : block.text;
  const size = block.kind === "meta" ? 9 : 10;
  return text
    .split("\n")
    .flatMap(raw => wrapPdfLine(raw.trim(), size))
    .filter(line => line.length > 0)
    .map(line => ({ text: line, size }));
};

const messagePdfLines = (
  message: IThreadExportDocument["messages"][number],
): IPdfLine[] => [
  {
    text: `${message.author} | ${new Date(message.createdAt).toISOString()}`,
    size: 11,
    bold: true,
    spaceBefore: 14,
  },
  ...message.blocks.flatMap(blockPdfLines),
];

const exportLines = (document: IThreadExportDocument): IPdfLine[] => [
  { text: document.title, size: 18, bold: true, spaceBefore: 0 },
  { text: documentMetaLine(document), size: 9, spaceBefore: 6 },
  ...document.messages.flatMap(messagePdfLines),
];

const pdfLineMetrics = (line: IPdfLine) => ({
  height: line.size * 1.4,
  spaceBefore: line.spaceBefore ?? 0,
});

const shouldBreakPage = (
  line: IPdfLine,
  pageLength: number,
  y: number,
  needed: number,
) =>
  pageLength > 0 &&
  (Boolean(line.pageBreakBefore) || y - needed < MARGIN_BOTTOM);

const paginateLines = (lines: readonly IPdfLine[]): IPdfLine[][] => {
  const pages: IPdfLine[][] = [];
  let page: IPdfLine[] = [];
  let y = MARGIN_TOP;
  for (const line of lines) {
    const { height, spaceBefore } = pdfLineMetrics(line);
    if (shouldBreakPage(line, page.length, y, spaceBefore + height)) {
      pages.push(page);
      page = [];
      y = MARGIN_TOP;
    }
    y -= spaceBefore;
    page.push(line);
    y -= height;
  }
  if (page.length > 0) pages.push(page);
  return pages.length > 0 ? pages : [[{ text: "", size: 10 }]];
};

const pageContentStream = (lines: readonly IPdfLine[]): string => {
  let y = MARGIN_TOP;
  const commands: string[] = [];
  for (const line of lines) {
    y -= line.spaceBefore ?? 0;
    y -= line.size * 1.4;
    const font = line.bold ? "F2" : "F1";
    commands.push(
      `BT /${font} ${line.size} Tf ${MARGIN_X} ${y.toFixed(2)} Td (${escapePdfString(line.text)}) Tj ET`,
    );
  }
  return commands.join("\n");
};

const buildObjects = (pages: readonly IPdfLine[][]): string[] => {
  const streams = pages.map(pageContentStream);
  const objects: string[] = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  const pageIds = pages.map((_, index) => 5 + index * 2);
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  pages.forEach((_, index) => {
    const pageId = pageIds[index] ?? 5 + index * 2;
    const contentId = pageId + 1;
    objects[contentId] =
      `<< /Length ${streams[index]?.length ?? 0} >>\nstream\n${streams[index] ?? ""}\nendstream`;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
  });
  return objects;
};

const buildPdfBytes = (pages: readonly IPdfLine[][]): Uint8Array => {
  const objects = buildObjects(pages);
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = pdf.length;
    pdf += `${index} 0 obj\n${objects[index] ?? ""}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index += 1) {
    pdf += `${String(offsets[index] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
};

export const threadExportPdf = (document: IThreadExportDocument): Uint8Array =>
  buildPdfBytes(paginateLines(exportLines(document)));

export const artifactExportPdf = (
  title: string,
  sections: readonly IArtifactTextSection[],
): Uint8Array => {
  const lines: IPdfLine[] = [
    { text: title, size: 18, bold: true, spaceBefore: 0 },
  ];
  for (const section of sections) {
    if (section.heading) {
      lines.push({
        text: section.heading,
        size: 14,
        bold: true,
        spaceBefore: 14,
        pageBreakBefore: section.pageBreak,
      });
    }
    const sectionLines = section.lines
      .flatMap(raw => wrapPdfLine(raw.trim(), 10))
      .filter(line => line.length > 0)
      .map(text => ({ text, size: 10 }));
    lines.push(...sectionLines);
  }
  return buildPdfBytes(paginateLines(lines));
};
