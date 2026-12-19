import type { IMessagePart, ISource } from "@uikit/shell-api/contracts";

export const normalizeSourceUrl = (raw: string) => {
  try {
    const url = new URL(raw.trim());
    url.hash = "";
    return url.href.endsWith("/") ? url.href.slice(0, -1) : url.href;
  } catch {
    return raw.trim();
  }
};

export const collectMessageSources = (
  parts: readonly IMessagePart[],
): ISource[] => {
  const seen = new Set<string>();
  const sources: ISource[] = [];
  for (const part of parts) {
    if (part.type !== "tool" || !part.sources) continue;
    for (const source of part.sources) {
      const key = normalizeSourceUrl(source.url);
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push(source);
    }
  }
  return sources;
};

export const sourcesByUrl = (sources: readonly ISource[]) =>
  new Map(sources.map(source => [normalizeSourceUrl(source.url), source]));

export const sourceHostname = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "source";
  }
};
