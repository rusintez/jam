import TurndownService from "turndown";
import type { IArtifactType } from "@uikit/shell-api/contracts";

export type ArtifactExportFormat =
  | "html"
  | "pdf"
  | "markdown"
  | "word"
  | "pptx";

export type IArtifactExportOption = {
  format: ArtifactExportFormat;
  label: string;
  badge: string;
};

const FORMAT_META: Record<
  ArtifactExportFormat,
  { label: string; badge: string; extension: string }
> = {
  html: { label: "HTML", badge: "HTML", extension: "html" },
  pdf: { label: "PDF", badge: "PDF", extension: "pdf" },
  markdown: { label: "Markdown", badge: "MD", extension: "md" },
  word: { label: "Word", badge: "W", extension: "doc" },
  pptx: { label: "PowerPoint", badge: "PPT", extension: "pptx" },
};

const FORMATS_BY_KIND: Record<IArtifactType, readonly ArtifactExportFormat[]> =
  {
    site: ["html"],
    deck: ["pptx", "pdf", "html"],
    doc: ["word", "pdf", "markdown"],
    design: ["pdf", "html"],
    board: ["pdf", "html"],
    file: ["html", "pdf", "markdown"],
    other: ["pdf", "html"],
  };

export const artifactExportOptions = (
  kind: IArtifactType,
): readonly IArtifactExportOption[] =>
  FORMATS_BY_KIND[kind].map(format => ({
    format,
    label: FORMAT_META[format].label,
    badge: FORMAT_META[format].badge,
  }));

export const artifactExportFilename = (
  title: string,
  format: ArtifactExportFormat,
): string => {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || "artifact"}.${FORMAT_META[format].extension}`;
};

export const artifactRawUrl = (previewUrl: string): string => {
  const url = new URL(
    previewUrl,
    globalThis.location?.origin ?? "http://localhost",
  );
  url.searchParams.set("raw", "1");
  return url.toString();
};

export const artifactEntryIsMarkdown = (entryPath: string): boolean =>
  /\.(md|markdown)$/i.test(entryPath);

export type IArtifactTextSection = {
  heading?: string;
  lines: string[];
  pageBreak?: boolean;
};

const compactText = (value: string | null | undefined): string =>
  (value ?? "").replace(/\s+/g, " ").trim();

const isHeadingElement = (element: Element) => /^H[1-6]$/.test(element.tagName);

const topLevelMatches = (doc: Document, selector: string) =>
  [...doc.querySelectorAll(selector)].filter(
    element => !element.parentElement?.closest(selector),
  );

const slideHeadingAndLines = (slide: Element) => {
  const headings = [...slide.querySelectorAll("h1, h2, h3, h4, h5, h6")]
    .map(element => compactText(element.textContent))
    .filter(Boolean);
  const heading = headings[0];
  const rawLines = [
    ...headings.slice(1),
    ...[...slide.querySelectorAll("li, p, blockquote")]
      .map(element => compactText(element.textContent))
      .filter(Boolean),
  ];
  const lines = rawLines.filter(
    (line, index) => line !== heading && line !== rawLines[index - 1],
  );
  if (lines.length > 0) return { heading, lines };
  const whole = compactText(slide.textContent);
  return { heading, lines: whole && whole !== heading ? [whole] : [] };
};

export const extractDeckSlides = (html: string): IArtifactTextSection[] => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc
    .querySelectorAll("script, style, noscript")
    .forEach(node => node.remove());
  for (const selector of ["[data-slide]", ".slide", "section"]) {
    const slides = topLevelMatches(doc, selector).filter(
      element => compactText(element.textContent).length > 0,
    );
    if (slides.length > 0) {
      return slides
        .map(slideHeadingAndLines)
        .filter(section => section.heading || section.lines.length > 0)
        .map((section, index) => ({
          ...section,
          heading: section.heading ?? `Slide ${index + 1}`,
          pageBreak: index > 0,
        }));
    }
  }
  return extractDocumentSections(html);
};

const usableBlockText = (block: Element): string => {
  if (block.matches("p") && block.parentElement?.closest("li, blockquote")) {
    return "";
  }
  return compactText(block.textContent);
};

export const extractDocumentSections = (
  html: string,
): IArtifactTextSection[] => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc
    .querySelectorAll("script, style, noscript")
    .forEach(node => node.remove());
  const sections: IArtifactTextSection[] = [];
  let current: IArtifactTextSection = { lines: [] };
  const flush = () => {
    if (current.heading || current.lines.length > 0) sections.push(current);
    current = { lines: [] };
  };
  const blocks = doc.body.querySelectorAll(
    "h1, h2, h3, h4, h5, h6, p, li, blockquote, pre",
  );
  for (const block of blocks) {
    const text = usableBlockText(block);
    if (!text) continue;
    if (isHeadingElement(block)) {
      flush();
      current.heading = text;
    } else {
      current.lines.push(text);
    }
  }
  flush();
  if (sections.length > 0) return sections;
  const fallback = compactText(doc.body.textContent);
  return fallback ? [{ lines: [fallback] }] : [];
};

export const artifactWordHtml = (title: string, html: string): string => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, noscript").forEach(node => node.remove());
  const styles = [...doc.querySelectorAll("style")]
    .map(node => node.textContent ?? "")
    .join("\n");
  const safeTitle = title
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>${styles}\nbody{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#111}img{max-width:100%}</style></head><body>${doc.body.innerHTML}</body></html>`;
};

const turndown = new TurndownService({
  headingStyle: "atx",
  bulletListMarker: "-",
  codeBlockStyle: "fenced",
});

export const artifactHtmlToMarkdown = (html: string): string => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc
    .querySelectorAll("script, style, noscript")
    .forEach(node => node.remove());
  return turndown.turndown(doc.body.innerHTML).trim().concat("\n");
};
