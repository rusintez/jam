export const isWikimediaUrl = (value: string | URL) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".wikimedia.org");
  } catch {
    return false;
  }
};

export const isWikimediaSource = (value: string) =>
  value.length <= 2_000 && isWikimediaUrl(value);
