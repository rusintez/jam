import { normalizeColor } from "./brand-colors";
import {
  findTags,
  sanitizeFontStack,
  sanitizeLine,
  tagAttributes,
} from "./html";
import type { IRenderedSite } from "./rendered-site";
import { normalizeSiteUrl } from "./site-capture";

export const publicAsset = (raw: string | undefined, base: string) => {
  if (!raw || raw.length > 500) return null;
  try {
    const url = normalizeSiteUrl(new URL(raw, base).href);
    if (url.search || url.href.length > 500) return null;
    return url.href.replaceAll("(", "%28").replaceAll(")", "%29");
  } catch {
    return null;
  }
};

export const logoFrom = (
  html: string,
  base: string,
  rendered?: IRenderedSite,
) => {
  const header = html.match(/<header\b[^>]*>([\s\S]*?)<\/header>/i)?.[1] ?? "";
  const logo = findTags(header, "img")
    .map(tagAttributes)
    .find(img =>
      /logo|wordmark/i.test([img.alt, img.class, img.src].join(" ")),
    );
  return publicAsset(rendered?.logo, base) ?? publicAsset(logo?.src, base);
};

const describeType = (element: IRenderedSite["body"]) =>
  `${sanitizeFontStack(element.font)} at ${element.size}, weight ${element.weight}`;

export const observationsOf = (page?: IRenderedSite) => {
  if (!page)
    return [
      "Static HTML and stylesheet declarations only. Verify the proposed roles against the live page.",
    ];
  const lines = [
    `Rendered page at ${page.viewport}. Body type uses ${describeType(page.body)}.`,
    `Canvas ${page.background}, body text ${page.color}.`,
  ];
  if (page.heading) lines.push(`Headline uses ${describeType(page.heading)}.`);
  if (page.action)
    lines.push(
      `Action fill ${page.action.background}, corner radius ${page.action.radius}, inline padding ${page.action.padding}.`,
    );
  if (page.imagery.length)
    lines.push(`Image labels include “${page.imagery.join("”, “")}”.`);
  return lines.map(line => sanitizeLine(line, 320));
};

export const renderedColors = (page?: IRenderedSite) => {
  if (!page) return [];
  return [
    page.action?.background,
    page.background,
    page.color,
    page.heading?.color,
  ]
    .map(value => normalizeColor(value ?? ""))
    .filter((color): color is string => !!color);
};
