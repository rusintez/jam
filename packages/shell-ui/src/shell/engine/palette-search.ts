type IMatchKind = "direct" | "fuzzy";

type IMatch = {
  kind: IMatchKind;
  quality: number;
};

const normalize = (value: string) =>
  value.toLowerCase().replace(/\s+/g, " ").trim();

const isWordBoundary = (text: string, index: number) =>
  index === 0 || !/[a-z0-9]/.test(text[index - 1] ?? "");

const directQuality = (text: string, phrase: string) => {
  if (!phrase || !text) return 0;
  if (text === phrase) return 1;
  if (text.startsWith(phrase)) return 0.96;
  let best = 0;
  let index = text.indexOf(phrase);
  while (index >= 0) {
    best = Math.max(best, isWordBoundary(text, index) ? 0.88 : 0.78);
    if (best >= 0.88) return best;
    index = text.indexOf(phrase, index + 1);
  }
  return best;
};

const fuzzySpan = (text: string, token: string, start: number) => {
  let cursor = 1;
  for (let index = start + 1; index < text.length; index++) {
    if (text[index] !== token[cursor]) continue;
    cursor += 1;
    if (cursor === token.length) return index - start + 1;
  }
  return 0;
};

const fuzzyQuality = (text: string, token: string) => {
  if (token.length < 2) return 0;
  let best = 0;
  for (let start = 0; start <= text.length - token.length; start++) {
    if (text[start] !== token[0]) continue;
    const span = fuzzySpan(text, token, start);
    if (span > 0) best = Math.max(best, token.length / span);
  }
  return best;
};

const tokenMatch = (text: string, token: string): IMatch | null => {
  const direct = directQuality(text, token);
  if (direct > 0) return { kind: "direct", quality: direct };
  const fuzzy = fuzzyQuality(text, token);
  return fuzzy > 0 ? { kind: "fuzzy", quality: fuzzy } : null;
};

const tokenMatches = (
  text: string,
  tokens: readonly string[],
): IMatch | null => {
  const matches: IMatch[] = [];
  for (const token of tokens) {
    const match = tokenMatch(text, token);
    if (!match) return null;
    matches.push(match);
  }
  const direct = matches.every(match => match.kind === "direct");
  const quality =
    matches.reduce((total, match) => total + match.quality, 0) / matches.length;
  return {
    kind: direct ? "direct" : "fuzzy",
    quality: direct ? quality * 0.95 : quality,
  };
};

const matchText = (
  text: string,
  phrase: string,
  tokens: readonly string[],
): IMatch | null => {
  if (!text) return null;
  const direct = directQuality(text, phrase);
  if (direct > 0) return { kind: "direct", quality: direct };
  return tokenMatches(text, tokens);
};

const titleScore = (match: IMatch) =>
  match.kind === "direct"
    ? 0.8 + 0.2 * match.quality
    : 0.5 + 0.2 * match.quality;

const detailScore = (match: IMatch) =>
  match.kind === "direct"
    ? 0.25 + 0.2 * match.quality
    : 0.05 + 0.15 * match.quality;

export const paletteItemScore = (
  search: string,
  title: string,
  details: readonly (string | null | undefined)[] = [],
) => {
  const phrase = normalize(search);
  if (!phrase) return 0;
  const tokens = phrase.split(" ");
  const titleText = normalize(title);
  const detailText = normalize(
    details.filter((detail): detail is string => Boolean(detail)).join(" "),
  );
  const titleMatch = matchText(titleText, phrase, tokens);
  if (titleMatch) return titleScore(titleMatch);
  const detailMatch = matchText(detailText, phrase, tokens);
  if (detailMatch) return detailScore(detailMatch);
  const combined = matchText(
    `${titleText} ${detailText}`.trim(),
    phrase,
    tokens,
  );
  return combined ? detailScore(combined) : 0;
};

export type IPaletteSearchable = {
  id: string;
  group: string;
  label: string;
  title?: string;
  hint?: string;
  keywords?: string;
};

export type IPaletteGroup<T extends IPaletteSearchable> = {
  heading: string;
  entries: T[];
};

type IScoredEntry<T extends IPaletteSearchable> = {
  entry: T;
  score: number;
};

const entryDetails = (entry: IPaletteSearchable) => [
  entry.title && entry.title !== entry.label ? entry.label : null,
  entry.hint,
  entry.keywords,
];

const groupOrderMap = (entries: readonly IPaletteSearchable[]) => {
  const order = new Map<string, number>();
  entries.forEach((entry, index) => {
    if (!order.has(entry.group)) order.set(entry.group, index);
  });
  return order;
};

const toGroups = <T extends IPaletteSearchable>(
  items: readonly IScoredEntry<T>[],
  order: ReadonlyMap<string, number>,
): IPaletteGroup<T>[] => {
  const groups = new Map<
    string,
    { heading: string; entries: T[]; score: number }
  >();
  for (const { entry, score } of items) {
    const existing = groups.get(entry.group);
    if (existing) {
      existing.entries.push(entry);
      existing.score = Math.max(existing.score, score);
      continue;
    }
    groups.set(entry.group, {
      heading: entry.group,
      entries: [entry],
      score,
    });
  }
  return [...groups.values()].toSorted(
    (left, right) =>
      right.score - left.score ||
      (order.get(left.heading) ?? 0) - (order.get(right.heading) ?? 0),
  );
};

export const rankPaletteEntries = <T extends IPaletteSearchable>(
  entries: readonly T[],
  search: string,
): IPaletteGroup<T>[] => {
  const order = groupOrderMap(entries);
  const phrase = normalize(search);
  if (!phrase) {
    return toGroups(
      entries.map(entry => ({ entry, score: 0 })),
      order,
    );
  }
  const scored = entries
    .map(entry => ({
      entry,
      score: paletteItemScore(
        phrase,
        entry.title ?? entry.label,
        entryDetails(entry),
      ),
    }))
    .filter(item => item.score > 0)
    .toSorted((left, right) => right.score - left.score);
  return toGroups(scored, order);
};
