import type {
  IMessagePart,
  IMentionKind,
  IMentionPart,
} from "@uikit/shell-api/contracts";

export type IComposerSegment =
  | { type: "text"; text: string }
  | { type: "mention"; part: IMentionPart };

const TOKEN_PREFIX = "@{m:";
const TOKEN_PATTERN = /@\{m:([^}]*)\}/g;

export const encodeMentionToken = (part: IMentionPart): string =>
  `${TOKEN_PREFIX}${encodeURIComponent(JSON.stringify([part.kind, part.id, part.label]))}}`;

const isMentionTuple = (value: unknown): value is [string, string, string] =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every(item => typeof item === "string");

const parseMentionToken = (body: string): IMentionPart | null => {
  try {
    const parsed = JSON.parse(decodeURIComponent(body)) as unknown;
    if (!isMentionTuple(parsed)) return null;
    const [kind, id, label] = parsed;
    if (!kind || !id || !label) return null;
    return {
      type: "mention",
      kind: kind as IMentionKind,
      id,
      label: label.slice(0, 160),
    };
  } catch {
    return null;
  }
};

export const parseComposerValue = (value: string): IComposerSegment[] => {
  const segments: IComposerSegment[] = [];
  let cursor = 0;
  for (const match of value.matchAll(TOKEN_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      segments.push({ type: "text", text: value.slice(cursor, index) });
    }
    const part = parseMentionToken(match[1] ?? "");
    segments.push(
      part ? { type: "mention", part } : { type: "text", text: match[0] },
    );
    cursor = index + match[0].length;
  }
  if (cursor < value.length) {
    segments.push({ type: "text", text: value.slice(cursor) });
  }
  return segments;
};

export const serializeComposerSegments = (
  segments: readonly IComposerSegment[],
): string =>
  segments
    .map(segment =>
      segment.type === "text" ? segment.text : encodeMentionToken(segment.part),
    )
    .join("");

/** Human-readable composer text, used for previews and a11y fallbacks. */
export const composerPlainText = (value: string): string =>
  parseComposerValue(value)
    .map(segment =>
      segment.type === "text" ? segment.text : `@${segment.part.label}`,
    )
    .join("");

const pushText = (parts: IMessagePart[], text: string) => {
  if (!text) return;
  const last = parts[parts.length - 1];
  if (last && last.type === "text") last.text += text;
  else parts.push({ type: "text", text });
};

const trimEdgeText = (parts: IMessagePart[]): IMessagePart[] => {
  const first = parts[0];
  if (first && first.type === "text")
    first.text = first.text.replace(/^\s+/, "");
  const last = parts[parts.length - 1];
  if (last && last.type === "text") last.text = last.text.replace(/\s+$/, "");
  return parts.filter(part => part.type !== "text" || part.text.length > 0);
};

const hasMessageContent = (parts: readonly IMessagePart[]) =>
  parts.some(part => part.type === "mention") ||
  parts.some(part => part.type === "text" && part.text.trim().length > 0);

/** Turn a composer value into message parts, trimming edge whitespace. */
export const composerMessageParts = (value: string): IMessagePart[] => {
  const parts: IMessagePart[] = [];
  for (const segment of parseComposerValue(value)) {
    if (segment.type === "text") pushText(parts, segment.text);
    else parts.push(segment.part);
  }
  const trimmed = trimEdgeText(parts);
  return hasMessageContent(trimmed) ? trimmed : [];
};
