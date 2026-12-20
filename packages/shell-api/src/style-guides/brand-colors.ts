export type IRgb = { r: number; g: number; b: number };

const NAMED_COLORS: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  navy: "#000080",
  gray: "#808080",
  grey: "#808080",
  silver: "#c0c0c0",
  orange: "#ffa500",
  purple: "#800080",
  teal: "#008080",
  yellow: "#ffff00",
  maroon: "#800000",
  olive: "#808000",
  lime: "#00ff00",
  aqua: "#00ffff",
  fuchsia: "#ff00ff",
};

const clamp = (value: number, min = 0, max = 255) =>
  Math.min(max, Math.max(min, Math.round(value)));

export const rgbToHex = ({ r, g, b }: IRgb) =>
  `#${[r, g, b]
    .map(value => clamp(value).toString(16).padStart(2, "0"))
    .join("")}`;

export const hexToRgb = (hex: string): IRgb => ({
  r: Number.parseInt(hex.slice(1, 3), 16),
  g: Number.parseInt(hex.slice(3, 5), 16),
  b: Number.parseInt(hex.slice(5, 7), 16),
});

const parseHex = (value: string): string | null => {
  const trimmed = value.trim().toLowerCase();
  if (Object.hasOwn(NAMED_COLORS, trimmed)) return NAMED_COLORS[trimmed];
  if (trimmed === "transparent") return null;
  if (/^#[0-9a-f]{8}$/.test(trimmed)) {
    const alpha = Number.parseInt(trimmed.slice(7, 9), 16) / 255;
    return alpha < 0.5 ? null : trimmed.slice(0, 7);
  }
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed
      .slice(1)
      .split("")
      .map(char => char + char)
      .join("")}`;
  }
  return null;
};

const parseRgb = (value: string): string | null => {
  const match = value.match(
    /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i,
  );
  if (!match) return null;
  const alpha = match[4]
    ? match[4].endsWith("%")
      ? Number.parseFloat(match[4]) / 100
      : Number.parseFloat(match[4])
    : 1;
  if (alpha < 0.5) return null;
  return rgbToHex({
    r: Number.parseFloat(match[1]!),
    g: Number.parseFloat(match[2]!),
    b: Number.parseFloat(match[3]!),
  });
};

const hueToRgb = (p: number, q: number, t: number) => {
  let value = t;
  if (value < 0) value += 1;
  if (value > 1) value -= 1;
  if (value < 1 / 6) return p + (q - p) * 6 * value;
  if (value < 1 / 2) return q;
  if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
  return p;
};

export const hslToHex = (h: number, s: number, l: number) => {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = Math.min(1, Math.max(0, s));
  const light = Math.min(1, Math.max(0, l));
  if (sat === 0) {
    const channel = Math.round(light * 255);
    return rgbToHex({ r: channel, g: channel, b: channel });
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  return rgbToHex({
    r: hueToRgb(p, q, hue + 1 / 3) * 255,
    g: hueToRgb(p, q, hue) * 255,
    b: hueToRgb(p, q, hue - 1 / 3) * 255,
  });
};

const parseHsl = (value: string): string | null => {
  const match = value.match(
    /^hsla?\(\s*([-\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i,
  );
  if (!match) return null;
  const alpha = match[4]
    ? match[4].endsWith("%")
      ? Number.parseFloat(match[4]) / 100
      : Number.parseFloat(match[4])
    : 1;
  if (alpha < 0.5) return null;
  return hslToHex(
    Number.parseFloat(match[1]!),
    Number.parseFloat(match[2]!) / 100,
    Number.parseFloat(match[3]!) / 100,
  );
};

export const normalizeColor = (value: string): string | null => {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith("#")) return parseHex(trimmed);
  if (trimmed.startsWith("rgb")) return parseRgb(trimmed);
  if (trimmed.startsWith("hsl")) return parseHsl(trimmed);
  return parseHex(trimmed);
};

const channelLuminance = (channel: number) => {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

export const luminance = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
};

export const contrastRatio = (a: string, b: string) => {
  const first = luminance(a);
  const second = luminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
};

export const hexToHsl = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const light = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l: light };
  const sat = delta / (1 - Math.abs(2 * light - 1));
  let hue = 0;
  if (max === red) hue = ((green - blue) / delta) % 6;
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return { h: (hue * 60 + 360) % 360, s: sat, l: light };
};

export const isNeutralColor = (hex: string) => {
  const { s, l } = hexToHsl(hex);
  return s < 0.14 || l > 0.94 || l < 0.06;
};

export const mixHex = (a: string, b: string, amount: number) => {
  const first = hexToRgb(a);
  const second = hexToRgb(b);
  const ratio = Math.min(1, Math.max(0, amount));
  return rgbToHex({
    r: first.r + (second.r - first.r) * ratio,
    g: first.g + (second.g - first.g) * ratio,
    b: first.b + (second.b - first.b) * ratio,
  });
};

export const pickForeground = (background: string) => {
  const white = "#ffffff";
  const ink = "#111827";
  return contrastRatio(background, white) >= contrastRatio(background, ink)
    ? white
    : ink;
};
