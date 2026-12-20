// Only project known scalar tokens into React styles. The guide is editable Markdown.
export const brandPreview = (content: string) => {
  const css = content.match(/^:root\s*\{([^{}]+)\}/m)?.[1];
  if (!css) return null;
  const tokens = new Map<string, string>();
  for (const match of css.matchAll(/--brand-([\w-]+):\s*([^;]+);/g)) {
    tokens.set(match[1]!, match[2]!.trim());
  }
  return previewOf(tokens, content);
};

const colorToken = (tokens: Map<string, string>, key: string) => {
  const value = tokens.get("color-" + key);
  return value && /^#[\da-f]{6}$/i.test(value) ? value : undefined;
};

const fontToken = (tokens: Map<string, string>, key: string) => {
  const value = tokens.get("font-" + key);
  return value && /^[\w '",-]{1,180}$/.test(value) ? value : undefined;
};

const previewOf = (tokens: Map<string, string>, content: string) => {
  const primary = colorToken(tokens, "primary");
  const foreground = colorToken(tokens, "on-primary");
  const background = colorToken(tokens, "background");
  const text = colorToken(tokens, "text");
  if (!primary || !foreground || !background || !text) return null;
  return {
    primary,
    foreground,
    background,
    text,
    ...detailTokens(tokens),
    ...previewCopy(content),
  };
};

const detailTokens = (tokens: Map<string, string>) => {
  const radius = tokens.get("radius-md") ?? "";
  const weight = tokens.get("heading-weight") ?? "";
  return {
    radius: /^\d{1,2}px$/.test(radius) ? radius : "8px",
    weight: /^\d{3}$/.test(weight) ? Number(weight) : 700,
    heading: fontToken(tokens, "heading"),
    body: fontToken(tokens, "body"),
    accent: colorToken(tokens, "accent"),
    secondary: colorToken(tokens, "secondary"),
  };
};

const previewCopy = (content: string) => ({
  brand:
    content.match(/^# (.+) brand guidelines & component library$/m)?.[1] ??
    "Brand preview",
  headline:
    content.match(
      /^> (?:Website headline|Tagline observed on site): (.+)$/m,
    )?.[1] ?? "What’s new this month",
  voice: content.match(/^- \*\*Voice:\*\* (.+)$/m)?.[1],
  notes: content.match(/^> Extraction notes: (.+)$/m)?.[1],
});

export const brandStylesheet = (content: string) =>
  Array.from(content.matchAll(/^`{3}css\s*\n([\s\S]*?)^`{3}\s*$/gm), match =>
    match[1].trim(),
  ).join("\n\n");
