export type ImageSearchResult = {
  id: string;
  title: string;
  thumbnail: string;
  width: number | null;
  height: number | null;
  format: string;
  creator: string | null;
  license: string | null;
  licenseUrl: string | null;
  landingUrl: string | null;
  provider: string | null;
  icon?: boolean;
};

export const imageResultMeta = (result: ImageSearchResult) => {
  const size =
    result.width && result.height
      ? `${result.width}×${result.height}`
      : "Unknown size";
  return `${size} · ${result.format}`;
};
