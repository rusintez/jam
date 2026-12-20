import { paletteFrom } from "./brand-palette";
import type { IRenderedSite } from "./rendered-site";
import { logoFrom, observationsOf, publicAsset } from "./brand-observations";
import {
  decodeHtmlEntities,
  metaTags,
  sanitizeFontStack,
  sanitizeLine,
  stripHtml,
} from "./html";
import type { ISiteCapture } from "./site-capture";

export type IBrandPalette = {
  primary: string;
  onPrimary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
};

export type IBrandEvidence = {
  sourceUrl: string;
  brandName: string;
  title: string;
  tagline: string;
  description: string;
  palette: IBrandPalette;
  headingFont: string;
  bodyFont: string;
  radiusPx: number;
  darkMode: boolean;
  observedColors: string[];
  referenceImage: string | null;
  logo: string | null;
  observations: string[];
  buttonPadding: number;
  headingWeight: number;
  warnings: string[];
};

const titleOf = (html: string) => {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? sanitizeLine(decodeHtmlEntities(match[1] ?? ""), 120) : "";
};

const brandNameOf = (
  meta: Record<string, string>,
  title: string,
  sourceUrl: string,
) => {
  const candidates = [
    meta["og:site_name"],
    meta["application-name"],
    title.split(/\s*[|–—]\s*|\s+-\s+/)[0],
  ];
  const found = candidates.find(value => {
    const clean = sanitizeLine(value ?? "", 60);
    return clean.length > 0 && clean.length <= 60;
  });
  if (found) return sanitizeLine(found, 60);
  const host = new URL(sourceUrl).hostname.replace(/^www\./, "");
  const base = host.split(".")[0] ?? host;
  return sanitizeLine(
    base
      .split(/[-_]/)
      .filter(Boolean)
      .map(part => `${part[0]!.toUpperCase()}${part.slice(1)}`)
      .join(" "),
    60,
  );
};

const descriptionOf = (meta: Record<string, string>) =>
  sanitizeLine(
    stripHtml(
      meta["description"] ??
        meta["og:description"] ??
        meta["twitter:description"] ??
        "",
    ),
    280,
  );

const taglineOf = (meta: Record<string, string>, title: string) => {
  const value = sanitizeLine(stripHtml(meta["og:title"] ?? ""), 120);
  return value && value !== title ? value : "";
};

const cssVariablesOf = (css: string) => {
  const vars: Record<string, string> = {};
  for (const match of css.matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;}{]+)/g)) {
    const name = match[1]!.toLowerCase();
    const value = match[2]!.trim();
    if (!(name in vars)) vars[name] = value;
  }
  return vars;
};

const genericFontStack = "system-ui, -apple-system, 'Segoe UI', sans-serif";

const withFallback = (value: string) =>
  /\b(sans-serif|serif|monospace|system-ui|cursive|fantasy)\b/i.test(value)
    ? value
    : `${value}, system-ui, sans-serif`;

const googleFontsOf = (html: string) => {
  const fonts: string[] = [];
  for (const match of html.matchAll(
    /fonts\.googleapis\.com\/css2?\?[^"']+/gi,
  )) {
    for (const family of match[0].matchAll(/family=([^&"']+)/gi)) {
      const raw =
        new URLSearchParams("family=" + family[1]).get("family") ?? "";
      const name = sanitizeFontStack(raw.split(":")[0] ?? "", 60);
      if (name && !fonts.includes(name)) fonts.push(name);
    }
  }
  return fonts;
};

const fontVarOf = (cssVars: Record<string, string>, pattern: RegExp) => {
  for (const [name, value] of Object.entries(cssVars)) {
    if (!/font/.test(name) || /weight|size|line|letter|style/.test(name)) {
      continue;
    }
    if (!pattern.test(name) || /^(normal|\d+)$/i.test(value.trim())) continue;
    return value;
  }
  return undefined;
};

const firstText = (...values: Array<string | undefined>) =>
  values.find(value => Boolean(value)) ?? "";

const fontOrDefault = (raw: string) => {
  const cleaned = sanitizeFontStack(raw, 140);
  return cleaned ? withFallback(cleaned) : genericFontStack;
};

const fontStackOf = (
  css: string,
  cssVars: Record<string, string>,
  html: string,
) => {
  const bodyVar = fontVarOf(cssVars, /(body|sans|family)/);
  const headingVar = fontVarOf(cssVars, /(heading|display|title)/);
  const google = googleFontsOf(html);
  const declared = css.match(/font-family\s*:\s*([^;}{]+)/i)?.[1];
  const bodyRaw = firstText(bodyVar, google[0], declared);
  const headingRaw = firstText(headingVar, google[1], google[0], bodyRaw);
  return {
    bodyFont: fontOrDefault(bodyRaw),
    headingFont: fontOrDefault(headingRaw),
  };
};

const radiusVarOf = (cssVars: Record<string, string>) => {
  for (const [name, value] of Object.entries(cssVars)) {
    if (/radius/.test(name)) return value;
  }
  return undefined;
};

const radiusFromText = (raw: string) => {
  const match = raw.match(/^\s*([\d.]+)\s*(px|rem|em)?/i);
  if (!match) return 12;
  const value = Number.parseFloat(match[1]!);
  if (!Number.isFinite(value)) return 12;
  const unit = (match[2] ?? "px").toLowerCase();
  const px = unit === "rem" || unit === "em" ? value * 16 : value;
  return Math.min(32, Math.max(0, Math.round(px)));
};

const radiusPxOf = (css: string, cssVars: Record<string, string>) => {
  const declared = css.match(/border-radius\s*:\s*([^;}{]+)/i)?.[1];
  return radiusFromText(firstText(radiusVarOf(cssVars), declared));
};

const numericToken = (
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
) => {
  const n = Number.parseFloat(raw ?? "");
  return Number.isFinite(n)
    ? Math.max(min, Math.min(max, Math.round(n)))
    : fallback;
};

const publicSource = (url: string) => {
  const source = new URL(url);
  source.search = "";
  source.hash = "";
  return source.href;
};

const actionTokens = (
  action: IRenderedSite["action"],
  fallbackRadius: number,
) => ({
  radiusPx: numericToken(action?.radius, fallbackRadius, 0, 48),
  buttonPadding: numericToken(action?.padding, 20, 8, 48),
});

const headingFamily = (heading: IRenderedSite["heading"], fallback: string) =>
  fontOrDefault(heading?.font ?? fallback);

const visualTokens = (
  page: IRenderedSite | undefined,
  fonts: ReturnType<typeof fontStackOf>,
  fallbackRadius: number,
) => ({
  headingFont: headingFamily(page?.heading, fonts.headingFont),
  bodyFont: fontOrDefault(page?.body.font ?? fonts.bodyFont),
  ...actionTokens(page?.action, fallbackRadius),
  headingWeight: numericToken(page?.heading?.weight, 700, 100, 1000),
});

export const analyzeSite = (
  capture: ISiteCapture,
  page?: IRenderedSite,
): IBrandEvidence => {
  const meta = metaTags(capture.html);
  const title = titleOf(capture.html);
  const cssVars = cssVariablesOf(capture.css);
  const colorSystem = paletteFrom(capture, meta, cssVars, page);
  const fonts = fontStackOf(capture.css, cssVars, capture.html);
  return {
    sourceUrl: publicSource(capture.url),
    brandName: brandNameOf(meta, title, capture.url),
    title,
    tagline:
      sanitizeLine(page?.heading?.text ?? "", 120) || taglineOf(meta, title),
    description: descriptionOf(meta),
    palette: colorSystem.palette,
    ...visualTokens(page, fonts, radiusPxOf(capture.css, cssVars)),
    darkMode: colorSystem.darkMode,
    observedColors: colorSystem.observedColors,
    referenceImage: publicAsset(
      meta["og:image"] ?? meta["twitter:image"],
      capture.url,
    ),
    logo: logoFrom(capture.html, capture.url, page),
    observations: observationsOf(page),
    warnings: capture.warnings,
  };
};
