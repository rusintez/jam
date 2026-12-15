import type { ImageSearchResult } from "../image-search-types";
import { iconifyIconUrl } from "../../iconify";
import { timeoutSignal } from "../../abort";
import type { IconifyCollection } from "./types";

export const iconQuery = (query: string) =>
  /\b(icon|icons|logo|logos)\b/i.test(query)
    ? query
        .replace(/\b(icon|icons|logo|logos)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";

export const cleanIconQuery = (query: string) =>
  query
    .replace(/\b(icon|icons|logo|logos)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

export const iconParts = (name: string) => {
  const [prefix, icon] = name.split(":");
  return prefix && icon ? { prefix, icon } : null;
};

export const collectionFor = (
  collections: Record<string, IconifyCollection> | undefined,
  prefix: string,
) => collections?.[prefix];

export const iconThumbnail = (prefix: string, icon: string, dark: boolean) =>
  iconifyIconUrl(prefix, icon, dark ? "#f0ece2" : undefined);

export const iconCredit = (collection: IconifyCollection | undefined) => {
  const license = collection?.license;
  return {
    creator: collection?.name ?? "Iconify",
    license: license?.title ?? "Icon set license",
    licenseUrl: license?.url ?? null,
  };
};

export const iconResult = (
  prefix: string,
  icon: string,
  collection: IconifyCollection | undefined,
  dark: boolean,
): ImageSearchResult | null => {
  const thumbnail = iconThumbnail(prefix, icon, dark);
  if (!thumbnail) return null;
  const credit = iconCredit(collection);
  return {
    id: `icon-${prefix}:${icon}`,
    title: icon.replace(/-/g, " "),
    thumbnail,
    width: 256,
    height: 256,
    format: "SVG",
    ...credit,
    landingUrl: `https://icon-sets.iconify.design/${prefix}/?icon=${icon}`,
    provider: "iconify",
    icon: true,
  };
};

export const toIcon = (
  name: string,
  collections: Record<string, IconifyCollection> | undefined,
  dark: boolean,
) => {
  const parts = iconParts(name);
  if (!parts) return null;
  return iconResult(
    parts.prefix,
    parts.icon,
    collectionFor(collections, parts.prefix),
    dark,
  );
};

export async function fetchIcons(term: string) {
  const response = await fetch(
    `https://api.iconify.design/search?query=${encodeURIComponent(term)}&limit=12`,
    { signal: timeoutSignal(10_000) },
  );
  if (!response.ok) return [];
  const data = (await response.json()) as {
    icons?: string[];
    collections?: Record<string, IconifyCollection>;
  };
  const dark =
    document.querySelector(".board-root")?.getAttribute("data-theme") ===
    "dark";
  return (data.icons ?? [])
    .map(name => toIcon(name, data.collections, dark))
    .filter((item): item is ImageSearchResult => Boolean(item));
}

export async function searchIcons(query: string, force = false) {
  const term = force ? cleanIconQuery(query) || query.trim() : iconQuery(query);
  if (!term) return [];
  try {
    return await fetchIcons(term);
  } catch {
    return [];
  }
}
