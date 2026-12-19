import { zArtifactType, type IArtifactType } from "../contracts";

type IArtifactClassifyInput = {
  title?: string;
  path?: string;
  entry?: string;
  html?: string;
};

const hasAnyWord = (text: string, words: readonly string[]) => {
  const tokens = new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  return words.some(word => tokens.has(word));
};

const KIND_HINTS: Record<
  Exclude<IArtifactType, "site" | "file" | "other">,
  readonly string[]
> = {
  deck: [
    "deck",
    "decks",
    "slide",
    "slides",
    "presentation",
    "presentations",
    "pitch",
    "keynote",
  ],
  doc: [
    "doc",
    "docs",
    "document",
    "documents",
    "brief",
    "briefs",
    "report",
    "reports",
    "spec",
    "specs",
    "proposal",
    "proposals",
    "memo",
    "memorandum",
    "notes",
    "readme",
    "prd",
  ],
  design: [
    "design",
    "designs",
    "mockup",
    "mockups",
    "wireframe",
    "wireframes",
    "prototype",
    "prototypes",
  ],
  board: ["board", "boards", "whiteboard", "moodboard", "moodboards"],
};

const META_TAG_RE = /<meta\b[^>]*>/gi;
const NAME_RE = /\bname\s*=\s*["']([^"']+)["']/i;
const CONTENT_RE = /\bcontent\s*=\s*["']([^"']+)["']/i;

const metaArtifactKindFromTag = (tag: string): IArtifactType | null => {
  const name = NAME_RE.exec(tag)?.[1]?.trim().toLowerCase();
  if (name !== "artifact-kind" && name !== "artifact-type") return null;
  const content = CONTENT_RE.exec(tag)?.[1]?.trim().toLowerCase();
  const parsed = zArtifactType.safeParse(content);
  return parsed.success ? parsed.data : null;
};

const metaArtifactKind = (html: string): IArtifactType | null => {
  for (const tag of html.match(META_TAG_RE) ?? []) {
    const kind = metaArtifactKindFromTag(tag);
    if (kind) return kind;
  }
  return null;
};

const DECK_HTML_RE =
  /reveal\.js|reveal\.initialize|class\s*=\s*["'][^"']*\breveal\b(?![-\w])[^"']*["']|\bslidev\b|\bmarp\b|impress\(\)\.init|data-slide(?:s)?\b|\b(?:id|class)\s*=\s*["'][^"']*\b(?:slide|slides|deck)\b[^"']*["']/i;

const keywordKind = (text: string): IArtifactType | null => {
  if (hasAnyWord(text, KIND_HINTS.deck)) return "deck";
  if (hasAnyWord(text, KIND_HINTS.doc)) return "doc";
  if (hasAnyWord(text, KIND_HINTS.design)) return "design";
  if (hasAnyWord(text, KIND_HINTS.board)) return "board";
  return null;
};

/**
 * Fallback classification for published HTML/static artifacts.
 * Explicit agent-provided kinds take precedence before this runs.
 */
export const classifyArtifact = (
  input: IArtifactClassifyInput,
): IArtifactType => {
  const html = input.html ?? "";
  const meta = metaArtifactKind(html);
  if (meta) return meta;
  if (/\.(?:md|markdown)$/i.test(input.entry ?? "")) return "doc";
  const text = [input.title, input.path, input.entry].filter(Boolean).join(" ");
  if (DECK_HTML_RE.test(html)) return "deck";
  return keywordKind(text) ?? "site";
};
