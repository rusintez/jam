import type { ImageSearchResult } from "../image-search-types";
import { timeoutSignal } from "../../abort";
import { searchIcons } from "./icons";

type DirectOpenverseImage = {
  id: string;
  title?: string | null;
  url?: string | null;
  width?: number | null;
  height?: number | null;
  filetype?: string | null;
  creator?: string | null;
  license?: string | null;
  license_url?: string | null;
  foreign_landing_url?: string | null;
  provider?: string | null;
  thumbnail?: string | null;
};

const directFormat = (image: DirectOpenverseImage) => {
  const extension = image.url?.split("?")[0]?.split(".").pop();
  const value = image.filetype ?? extension ?? "image";
  return value.toUpperCase() === "JPG" ? "JPEG" : value.toUpperCase();
};

const nonNull = <T>(value: T | null | undefined): T | null => value ?? null;
const trimmed = (value: string | null | undefined, fallback: string) =>
  value?.trim() || fallback;

const directImage = (image: DirectOpenverseImage): ImageSearchResult => ({
  id: image.id,
  title: trimmed(image.title, "Untitled image"),
  thumbnail: image.thumbnail ?? `/api/images/openverse/${image.id}`,
  width: nonNull(image.width),
  height: nonNull(image.height),
  format: directFormat(image),
  creator: nonNull(image.creator),
  license: nonNull(image.license),
  licenseUrl: nonNull(image.license_url),
  landingUrl: nonNull(image.foreign_landing_url),
  provider: nonNull(image.provider),
});

async function fetchDirect(candidate: string) {
  const url = new URL("https://api.openverse.org/v1/images/");
  url.searchParams.set("q", candidate);
  url.searchParams.set("page_size", "20");
  url.searchParams.set("mature", "false");
  const response = await fetch(url, { signal: timeoutSignal(10_000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    results?: DirectOpenverseImage[];
  };
  return (data.results ?? [])
    .map(directImage)
    .filter(image => image.width && image.height);
}

export async function searchDirect(query: string) {
  const relaxed = query
    .replace(
      /\b(icon|icons|logo|logos|image|images|picture|pictures|photo|photos)\b/gi,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  const variants = relaxed && relaxed !== query ? [query, relaxed] : [query];
  for (const candidate of variants) {
    try {
      const results = await fetchDirect(candidate);
      if (results === null || results.length) return results;
    } catch {
      return null;
    }
  }
  return [];
}

async function fetchServerImages(value: string) {
  const response = await fetch(
    `/api/images/search?q=${encodeURIComponent(value)}`,
    { signal: timeoutSignal(10_000) },
  );
  if (!response.ok) throw new Error("Search failed");
  const data = (await response.json()) as { results?: ImageSearchResult[] };
  return data.results ?? [];
}

async function fallbackSearch(
  value: string,
  direct: ImageSearchResult[] | null,
) {
  try {
    return { results: await fetchServerImages(value), error: false };
  } catch {
    return direct !== null
      ? { results: [], error: false }
      : { results: [], error: true };
  }
}

type SearchOutcome = { results: ImageSearchResult[]; error: boolean } | null;

export async function resolveSearch(
  value: string,
  iconMode: boolean,
  current: () => boolean,
): Promise<SearchOutcome> {
  const icons = await searchIcons(value, iconMode);
  if (!current()) return null;
  if (iconMode) return { results: icons, error: false };
  const direct = await searchDirect(value);
  if (!current()) return null;
  const combined = [...icons, ...(direct ?? [])];
  if (combined.length) return { results: combined, error: false };
  const fallback = await fallbackSearch(value, direct);
  return current() ? fallback : null;
}
