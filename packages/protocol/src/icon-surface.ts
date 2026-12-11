export type IconSurface = "transparent" | "card";

const svgParts = (svg: string) => {
  const match = /<svg\b([^>]*)>([\s\S]*)<\/svg>/i.exec(svg.trim());
  if (!match) return null;
  const viewBox = /viewBox="([^"]+)"/i.exec(match[1] ?? "")?.[1];
  return { inner: match[2] ?? "", viewBox: viewBox ?? "0 0 24 24" };
};

export function wrapIconSvg(svg: string, surface: IconSurface) {
  if (surface === "transparent") return svg;
  const parts = svgParts(svg);
  if (!parts) return svg;
  const size = 96;
  const pad = 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect x="0.5" y="0.5" width="${size - 1}" height="${size - 1}" rx="14" fill="#808080" fill-opacity="0.16" stroke="#808080" stroke-opacity="0.2"/><svg x="${pad}" y="${pad}" width="${size - pad * 2}" height="${size - pad * 2}" viewBox="${parts.viewBox}">${parts.inner}</svg></svg>`;
}
