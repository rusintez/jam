import { buildBrandStyleGuide } from "./brand-guide";
import { analyzeSite } from "./brand-extract";
import { captureSite, type ISiteFetcher } from "./site-capture";

export type IBuiltBrandGuide = {
  name: string;
  content: string;
  sourceUrl: string;
  warnings: string[];
};

export const buildBrandGuideFromUrl = async (
  url: string,
  fetcher: ISiteFetcher = fetch,
): Promise<IBuiltBrandGuide> => {
  const capture = await captureSite(url, fetcher);
  const evidence = analyzeSite(capture);
  return {
    name: "DESIGN.md",
    content: buildBrandStyleGuide(evidence),
    sourceUrl: capture.url,
    warnings: capture.warnings,
  };
};
