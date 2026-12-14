import { wrapIconSvg, type IconSurface } from "@uikit/protocol/icon-surface";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { iconifyIconUrl } from "../iconify";
import type { ImageSearchResult } from "./image-search-types";
import { timeoutSignal } from "../abort";

type BoardApi = TypesOf<typeof board>["api"];

const MAX_BYTES = 10 * 1024 * 1024;

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(blob);
  });

const svgToPng = async (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0, 512, 512);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
};

async function download(result: ImageSearchResult) {
  const response = await fetch(result.thumbnail, {
    signal: timeoutSignal(15_000),
  });
  if (!response.ok) throw new Error("Could not download image");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) throw new Error("Image is too large");
  const blob = await response.blob();
  if (!blob.type.startsWith("image/") || blob.size > MAX_BYTES) {
    throw new Error("Not a usable image");
  }
  return blob;
}

async function imageFile(
  blob: Blob,
  result: ImageSearchResult,
  surface: IconSurface,
) {
  if (!result.icon || surface !== "card") return { file: blob, card: false };
  const svg = await blob.text();
  return {
    file: new Blob([wrapIconSvg(svg, "card")], { type: "image/svg+xml" }),
    card: true,
  };
}

async function imageData(
  file: Blob,
  original: Blob,
  result: ImageSearchResult,
  card: boolean,
  uploaded: string | null,
) {
  if (uploaded?.trim()) return uploaded;
  if (card) return blobToDataUrl(file);
  return result.icon ? svgToPng(original) : blobToDataUrl(original);
}

const uploadIfNeeded = async (
  uploadImage: ((file: Blob) => Promise<string | null>) | undefined,
  file: Blob,
) => (uploadImage ? await uploadImage(file).catch(() => null) : null);

export async function insertSearchImage(
  api: BoardApi,
  result: ImageSearchResult,
  uploadImage: ((file: Blob) => Promise<string | null>) | undefined,
  surface: IconSurface,
  isAlive: () => boolean,
) {
  const blob = await download(result);
  const { file, card } = await imageFile(blob, result, surface);
  if (!isAlive()) return;
  const uploaded = await uploadIfNeeded(uploadImage, file);
  const data = await imageData(file, blob, result, card, uploaded);
  if (!isAlive()) return;
  const size = result.icon ? 96 : undefined;
  const width = size ?? result.width ?? 640;
  const height = size ?? result.height ?? 480;
  api.addImage(
    data,
    width,
    height,
    undefined,
    result.title,
    Boolean(result.icon),
  );
}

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

const nonNull = <T,>(value: T | null | undefined): T | null => value ?? null;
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

type IconifyCollection = {
  name?: string;
  license?: { title?: string; url?: string };
};

const iconQuery = (query: string) =>
  /\b(icon|icons|logo|logos)\b/i.test(query)
    ? query
        .replace(/\b(icon|icons|logo|logos)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";

const cleanIconQuery = (query: string) =>
  query
    .replace(/\b(icon|icons|logo|logos)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

const iconParts = (name: string) => {
  const [prefix, icon] = name.split(":");
  return prefix && icon ? { prefix, icon } : null;
};

const collectionFor = (
  collections: Record<string, IconifyCollection> | undefined,
  prefix: string,
) => collections?.[prefix];

const iconThumbnail = (prefix: string, icon: string, dark: boolean) =>
  iconifyIconUrl(prefix, icon, dark ? "#f0ece2" : undefined);

const iconCredit = (collection: IconifyCollection | undefined) => {
  const license = collection?.license;
  return {
    creator: collection?.name ?? "Iconify",
    license: license?.title ?? "Icon set license",
    licenseUrl: license?.url ?? null,
  };
};

const iconResult = (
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

const toIcon = (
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

async function fetchIcons(term: string) {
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
