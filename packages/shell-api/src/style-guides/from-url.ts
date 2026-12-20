import { buildBrandStyleGuide } from "./brand-guide";
import { analyzeSite } from "./brand-extract";
import { interpretBrand } from "./brand-direction";
import { renderSite } from "./rendered-site";
import {
  captureSite,
  type ISiteCapture,
  type ISiteFetcher,
} from "./site-capture";

export type IBuiltBrandGuide = {
  name: string;
  content: string;
  sourceUrl: string;
  warnings: string[];
};

type IBrandServices = {
  browser?: BrowserRun;
  key?: string;
};

const inspect = async (
  browser: BrowserRun | undefined,
  capture: ISiteCapture,
) => {
  const page = browser
    ? await renderSite(browser, capture.url).catch(() => undefined)
    : undefined;
  if (browser && !page)
    capture.warnings.push(
      "Live preview unavailable. Check the colors and fonts from the page source.",
    );
  return page;
};

export const buildBrandGuideFromUrl = async (
  url: string,
  fetcher: ISiteFetcher = fetch,
  services: IBrandServices = {},
): Promise<IBuiltBrandGuide> => {
  const capture = await captureSite(url, fetcher);
  const page = await inspect(services.browser, capture);
  const evidence = analyzeSite(capture, page);
  const direction = services.key
    ? await interpretBrand(services.key, evidence).catch(() => null)
    : null;
  if (services.key && !direction)
    evidence.warnings.push(
      "Writing suggestions use basic defaults. Review them before saving.",
    );
  return {
    name: "DESIGN.md",
    content: buildBrandStyleGuide(evidence, direction),
    sourceUrl: evidence.sourceUrl,
    warnings: evidence.warnings,
  };
};
