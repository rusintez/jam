import {
  contrastRatio,
  hexToHsl,
  isNeutralColor,
  luminance,
  mixHex,
  normalizeColor,
  pickForeground,
} from "./brand-colors";
import { renderedColors } from "./brand-observations";
import type { IRenderedSite } from "./rendered-site";
import type { ISiteCapture } from "./site-capture";

type IColorRole = "brand" | "background" | "text" | "border" | "status";

type IColorCandidate = {
  hex: string;
  weight: number;
  brand: number;
  background: number;
  text: number;
};

const COLOR_TOKEN = /#[0-9a-f]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/gi;

const variableRole = (name: string): IColorRole | undefined => {
  const key = name.toLowerCase();
  if (/(primary|brand|accent|secondary|cta|link)/.test(key)) return "brand";
  if (/(background|surface|canvas|page|\bbg\b)/.test(key)) return "background";
  if (/(foreground|text|ink|body|\bfg\b)/.test(key)) return "text";
  if (/(border|divider|line)/.test(key)) return "border";
  if (/(success|warning|danger|error|destructive)/.test(key)) return "status";
  return undefined;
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
  current.weight = Math.max(current.weight, weight);
  if (role === "brand") current.brand = Math.max(current.brand, weight);
  if (role === "background")
    current.background = Math.max(current.background, weight);
  if (role === "text") current.text = Math.max(current.text, weight);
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

const brandColorsOf = (
  candidates: readonly IColorCandidate[],
  fill?: string,
) => {
  const used = new Set<string>();
  const primary =
    normalizeColor(fill ?? "") ?? pickBrandColor(candidates, used) ?? "#2563eb";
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

const readable = (color: string, background: string) => {
  if (contrastRatio(color, background) >= 4.5) return color;
  const preferred = pickForeground(background);
  return contrastRatio(preferred, background) >= 4.5 ? preferred : "#000000";
};

const backgroundOf = (
  candidates: IColorCandidate[],
  dark: boolean,
  page?: IRenderedSite,
) =>
  normalizeColor(page?.background ?? "") ??
  pickRoleColor(candidates, "background") ??
  (dark ? "#0b1020" : "#ffffff");

const onPrimary = (primary: string, page?: IRenderedSite) =>
  readable(
    normalizeColor(page?.action?.color ?? "") ?? pickForeground(primary),
    primary,
  );

export const paletteFrom = (
  capture: ISiteCapture,
  meta: Record<string, string>,
  cssVars: Record<string, string>,
  page?: IRenderedSite,
) => {
  const candidates = collectColors(capture, meta, cssVars);
  const { primary, secondary, accent } = brandColorsOf(
    candidates,
    page?.action?.background,
  );
  const background = backgroundOf(
    candidates,
    darkHintOf(meta, capture.css),
    page,
  );
  const darkMode = luminance(background) < 0.35;
  const preferred =
    normalizeColor(page?.color ?? "") ??
    textColorFor(candidates, background, darkMode);
  const text = readable(preferred, background);
  const surface = mixHex(background, text, darkMode ? 0.06 : 0.04);
  return {
    darkMode,
    observedColors: [
      ...new Set([
        ...renderedColors(page),
        ...candidates.map(item => item.hex),
      ]),
    ].slice(0, 8),
    palette: {
      primary,
      onPrimary: onPrimary(primary, page),
      secondary,
      accent,
      background,
      surface,
      text,
      muted: readable(mixHex(text, background, 0.28), surface),
      border: mixHex(text, background, 0.82),
      success: "#16a34a",
      warning: "#d97706",
      danger: "#dc2626",
    },
  };
};
