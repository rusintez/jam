import {
  contrastRatio,
  hexToHsl,
  isNeutralColor,
  luminance,
  mixHex,
  normalizeColor,
  pickForeground,
} from "./brand-colors";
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
  warnings: string[];
};

type IColorRole = "brand" | "background" | "text" | "border" | "status";

type IColorCandidate = {
  hex: string;
  weight: number;
  brand: number;
  background: number;
  text: number;
};

const COLOR_TOKEN = /#[0-9a-f]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/gi;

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

const variableRole = (name: string): IColorRole | undefined => {
  const key = name.toLowerCase();
  if (/(primary|brand|accent|secondary|cta|link)/.test(key)) return "brand";
  if (/(background|surface|canvas|page|\bbg\b)/.test(key)) return "background";
  if (/(foreground|text|ink|body|\bfg\b)/.test(key)) return "text";
  if (/(border|divider|line)/.test(key)) return "border";
  if (/(success|warning|danger|error|destructive)/.test(key)) return "status";
  return undefined;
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

const bumpCandidate = (
  candidates: Map<string, IColorCandidate>,
  raw: string,
  weight: number,
  role?: IColorRole,
) => {
  const hex = normalizeColor(raw);
  if (!hex) return;
  const current = candidates.get(hex) ?? {
    hex,
    weight: 0,
    brand: 0,
    background: 0,
    text: 0,
  };
  current.weight += weight;
  if (role === "brand") current.brand += weight;
  if (role === "background") current.background += weight;
  if (role === "text") current.text += weight;
  candidates.set(hex, current);
};

const declarationRole = (property: string): IColorRole | undefined => {
  if (property.startsWith("--")) return undefined;
  if (property.includes("background")) return "background";
  if (property === "color") return "text";
  if (property.startsWith("border")) return "border";
  return undefined;
};

const addDeclarationColors = (
  candidates: Map<string, IColorCandidate>,
  css: string,
) => {
  for (const match of css.matchAll(/([a-z-]+)\s*:\s*([^;}{]+)/gi)) {
    const property = match[1]!.toLowerCase();
    const role = declarationRole(property);
    if (property.startsWith("--")) continue;
    const weight = property.includes("border") ? 1 : 2;
    for (const color of match[2]!.match(COLOR_TOKEN) ?? []) {
      bumpCandidate(candidates, color, weight, role);
    }
  }
};

const variableWeight = (role: IColorRole | undefined) => {
  if (role === "brand") return 80;
  if (role === "background" || role === "text") return 30;
  return role ? 5 : 10;
};

const collectColors = (
  capture: ISiteCapture,
  meta: Record<string, string>,
  cssVars: Record<string, string>,
) => {
  const candidates = new Map<string, IColorCandidate>();
  bumpCandidate(candidates, meta["theme-color"] ?? "", 100, "brand");
  bumpCandidate(candidates, meta["msapplication-tilecolor"] ?? "", 40, "brand");
  for (const [name, value] of Object.entries(cssVars)) {
    const role = variableRole(name);
    bumpCandidate(candidates, value, variableWeight(role), role);
  }
  addDeclarationColors(candidates, capture.css);
  for (const color of capture.html.match(COLOR_TOKEN) ?? []) {
    bumpCandidate(candidates, color, 1);
  }
  return [...candidates.values()].toSorted((a, b) => b.weight - a.weight);
};

const isSaturatedColor = (hex: string) =>
  !isNeutralColor(hex) && hexToHsl(hex).s >= 0.35;

const pickBrandColor = (
  candidates: readonly IColorCandidate[],
  excluded: Set<string>,
) =>
  candidates.find(
    item =>
      !excluded.has(item.hex) && item.brand > 0 && !isNeutralColor(item.hex),
  )?.hex ??
  candidates.find(
    item =>
      !excluded.has(item.hex) &&
      item.brand === 0 &&
      item.background === 0 &&
      item.text === 0 &&
      isSaturatedColor(item.hex),
  )?.hex ??
  candidates.find(item => !excluded.has(item.hex) && item.brand > 0)?.hex ??
  null;

const pickRoleColor = (
  candidates: readonly IColorCandidate[],
  key: "background" | "text",
) => {
  const byRole = candidates
    .filter(item => item[key] > 0)
    .toSorted((a, b) => b[key] - a[key]);
  return byRole[0]?.hex ?? null;
};

const brandColorsOf = (candidates: readonly IColorCandidate[]) => {
  const used = new Set<string>();
  const primary = pickBrandColor(candidates, used) ?? "#2563eb";
  used.add(primary);
  const secondary =
    pickBrandColor(candidates, used) ?? mixHex(primary, "#111827", 0.35);
  used.add(secondary);
  const accent =
    pickBrandColor(candidates, used) ?? mixHex(primary, "#ffffff", 0.4);
  return { primary, secondary, accent };
};

const darkHintOf = (meta: Record<string, string>, css: string) => {
  if (/color-scheme\s*:\s*dark/i.test(css)) return true;
  if (/dark/i.test(meta["color-scheme"] ?? "")) return true;
  const theme = normalizeColor(meta["theme-color"] ?? "") ?? "#ffffff";
  return Boolean(meta["theme-color"]) && luminance(theme) < 0.3;
};

const textColorFor = (
  candidates: readonly IColorCandidate[],
  background: string,
  darkMode: boolean,
) => {
  const observed = pickRoleColor(candidates, "text");
  const fallback = darkMode ? "#f8fafc" : "#111827";
  if (!observed) return fallback;
  return contrastRatio(observed, background) >= 4.5 ? observed : fallback;
};

const paletteFrom = (
  candidates: readonly IColorCandidate[],
  meta: Record<string, string>,
  css: string,
) => {
  const { primary, secondary, accent } = brandColorsOf(candidates);
  const darkHint = darkHintOf(meta, css);
  const background =
    pickRoleColor(candidates, "background") ??
    (darkHint ? "#0b1020" : "#ffffff");
  const darkMode = luminance(background) < 0.35;
  const text = textColorFor(candidates, background, darkMode);
  return {
    darkMode,
    observedColors: candidates.slice(0, 8).map(item => item.hex),
    palette: {
      primary,
      onPrimary: pickForeground(primary),
      secondary,
      accent,
      background,
      surface: mixHex(background, text, darkMode ? 0.06 : 0.04),
      text,
      muted: mixHex(text, background, 0.45),
      border: mixHex(text, background, 0.82),
      success: "#16a34a",
      warning: "#d97706",
      danger: "#dc2626",
    },
  };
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
      const raw = decodeURIComponent(family[1]!.replace(/\+/g, " "));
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
  const unit = (match[2] ?? "px").toLowerCase();
  const px = unit === "rem" || unit === "em" ? value * 16 : value;
  return Math.min(32, Math.max(0, Math.round(px)));
};

const radiusPxOf = (css: string, cssVars: Record<string, string>) => {
  const declared = css.match(/border-radius\s*:\s*([^;}{]+)/i)?.[1];
  return radiusFromText(firstText(radiusVarOf(cssVars), declared));
};

const referenceImageOf = (meta: Record<string, string>) => {
  const raw = meta["og:image"] ?? meta["twitter:image"] ?? "";
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return sanitizeLine(url.toString(), 500);
  } catch {
    return null;
  }
};

export const analyzeSite = (capture: ISiteCapture): IBrandEvidence => {
  const meta = metaTags(capture.html);
  const title = titleOf(capture.html);
  const cssVars = cssVariablesOf(capture.css);
  const colors = collectColors(capture, meta, cssVars);
  const colorSystem = paletteFrom(colors, meta, capture.css);
  const fonts = fontStackOf(capture.css, cssVars, capture.html);
  return {
    sourceUrl: capture.url,
    brandName: brandNameOf(meta, title, capture.url),
    title,
    tagline: taglineOf(meta, title),
    description: descriptionOf(meta),
    palette: colorSystem.palette,
    headingFont: fonts.headingFont,
    bodyFont: fonts.bodyFont,
    radiusPx: radiusPxOf(capture.css, cssVars),
    darkMode: colorSystem.darkMode,
    observedColors: colorSystem.observedColors,
    referenceImage: referenceImageOf(meta),
    warnings: capture.warnings,
  };
};
