const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
};

const decodeNumericEntity = (entity: string) => {
  const hex = entity[1]?.toLowerCase() === "x";
  const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return "";
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
};

const decodeEntity = (entity: string) =>
  entity.startsWith("#")
    ? decodeNumericEntity(entity)
    : (NAMED_ENTITIES[entity.toLowerCase()] ?? "");

export const decodeHtmlEntities = (value: string) =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (_, entity: string) =>
    decodeEntity(entity),
  );

export const stripHtml = (value: string) =>
  decodeHtmlEntities(
    value
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();

const stripControlChars = (value: string) =>
  Array.from(value, char => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 ? " " : char;
  }).join("");

export const sanitizeLine = (value: string, max = 240) => {
  const cleaned = stripControlChars(value)
    .replace(/[`<>[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > max
    ? `${cleaned.slice(0, max - 1).trimEnd()}…`
    : cleaned;
};

export const sanitizeFontStack = (value: string, max = 140) => {
  const cleaned = value
    .replace(/[^a-zA-Z0-9 ,"'_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, max).trim();
};

export const tagAttributes = (tag: string) => {
  const body = tag.replace(/^<\s*[a-z0-9-]+/i, "").replace(/\/?\s*>$/, "");
  const attrs: Record<string, string> = {};
  const pattern =
    /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(body))) {
    const name = match[1]!.toLowerCase();
    if (name in attrs) continue;
    attrs[name] = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
};

export const findTags = (html: string, tag: string) =>
  html.match(new RegExp(`<${tag}\\b[^>]*>`, "gi")) ?? [];

export const metaTags = (html: string) => {
  const result: Record<string, string> = {};
  for (const tag of findTags(html, "meta")) {
    const attrs = tagAttributes(tag);
    const key = (attrs.property ?? attrs.name ?? "").trim().toLowerCase();
    if (key && attrs.content && !(key in result)) {
      result[key] = attrs.content;
    }
  }
  return result;
};
