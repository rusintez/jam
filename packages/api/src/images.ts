type OpenverseImage = {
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
  attribution?: string | null;
  thumbnail?: string | null;
};

const imageFormat = (image: OpenverseImage) => {
  const extension = image.url?.split("?")[0]?.split(".").pop();
  const value = image.filetype ?? extension ?? "image";
  return value.toUpperCase() === "JPG" ? "JPEG" : value.toUpperCase();
};

const nullable = <T>(value: T | null | undefined): T | null => value ?? null;

const imagePayload = (image: OpenverseImage) => ({
  id: image.id,
  title: image.title?.trim() || "Untitled image",
  thumbnail: image.thumbnail ?? `/api/images/openverse/${image.id}`,
  width: nullable(image.width),
  height: nullable(image.height),
  format: imageFormat(image),
  creator: nullable(image.creator),
  license: nullable(image.license),
  licenseUrl: nullable(image.license_url),
  landingUrl: nullable(image.foreign_landing_url),
  provider: nullable(image.provider),
});

type WikimediaPage = {
  pageid: number;
  title?: string;
  imageinfo?: {
    thumburl?: string;
    width?: number;
    height?: number;
    mime?: string;
    descriptionurl?: string;
    extmetadata?: Record<string, { value?: string }>;
  }[];
};

const stripMarkup = (value?: string) =>
  value?.replace(/<[^>]*>/g, "").trim() ?? "";

const queryVariants = (query: string) => {
  const relaxed = query
    .replace(
      /\b(icon|icons|logo|logos|image|images|picture|pictures|photo|photos)\b/gi,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  return relaxed && relaxed !== query ? [query, relaxed] : [query];
};

const searchOpenverse = async (query: string) => {
  const url = new URL("https://api.openverse.org/v1/images/");
  url.searchParams.set("q", query);
  url.searchParams.set("page_size", "20");
  url.searchParams.set("mature", "false");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "uikit-board" },
      });
      if (response.ok) {
        const data = (await response.json()) as { results?: OpenverseImage[] };
        return (data.results ?? [])
          .map(imagePayload)
          .filter(image => image.width && image.height);
      }
    } catch {
      // Try once more, then fall back to Wikimedia Commons.
    }
    if (attempt === 0) {
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
  return null;
};

const textValue = (value?: string) => stripMarkup(value) || null;
const wikimediaFormat = (mime?: string) =>
  (mime?.split("/")[1] ?? "image").toUpperCase();
const wikimediaTitle = (title?: string) => textValue(title) ?? "Untitled image";
const wikimediaLicense = (meta: Record<string, { value?: string }>) =>
  textValue(meta.LicenseShortName?.value) ?? textValue(meta.License?.value);
const wikimediaLicenseUrl = (meta: Record<string, { value?: string }>) =>
  textValue(meta.LicenseUrl?.value);
const wikimediaLanding = (url?: string) => url ?? null;

const wikimediaPayload = (page: WikimediaPage) => {
  const info = page.imageinfo?.[0];
  if (!info?.thumburl || !info.width || !info.height) return null;
  const meta = info.extmetadata ?? {};
  return {
    id: `wm-${page.pageid}`,
    title: wikimediaTitle(page.title),
    thumbnail: `/api/images/wikimedia?src=${encodeURIComponent(info.thumburl)}`,
    width: info.width,
    height: info.height,
    format: wikimediaFormat(info.mime),
    creator: textValue(meta.Artist?.value),
    license: wikimediaLicense(meta),
    licenseUrl: wikimediaLicenseUrl(meta),
    landingUrl: wikimediaLanding(info.descriptionurl),
    provider: "wikimedia",
  };
};

const searchWikimedia = async (query: string) => {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", `filetype:bitmap ${query}`);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", "20");
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|size|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "600");
  url.searchParams.set("format", "json");
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "uikit-board" },
    });
  } catch {
    return [];
  }
  if (!response.ok) return [];
  const data = (await response.json()) as {
    query?: { pages?: Record<string, WikimediaPage> };
  };
  return Object.values(data.query?.pages ?? {}).flatMap(page => {
    const result = wikimediaPayload(page);
    return result ? [result] : [];
  });
};

const openverseVariants = async (variants: string[]) => {
  let hadSuccess = false;
  for (const candidate of variants) {
    const results = await searchOpenverse(candidate);
    if (results?.length) return results;
    if (results !== null) hadSuccess = true;
  }
  return hadSuccess ? [] : null;
};

const wikimediaVariants = async (variants: string[]) => {
  for (const candidate of variants) {
    const results = await searchWikimedia(candidate);
    if (results.length) return results;
  }
  return [];
};

export const searchImages = async (query: string) => {
  const variants = queryVariants(query);
  const openverse = await openverseVariants(variants);
  if (openverse?.length) return openverse;
  const wikimedia = await wikimediaVariants(variants);
  if (wikimedia.length) return wikimedia;
  return openverse === null ? null : [];
};
