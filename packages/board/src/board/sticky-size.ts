export const STICKY_PADDING = 20;
export const STICKY_MIN_HEIGHT = 120;
const GRID = 8;

export const stickyContentWidth = (width: number) => {
  const safe = Number.isFinite(width) ? width : 0;
  return Math.max(20, safe - STICKY_PADDING * 2);
};

export type StickyMeasure = (
  html: string | undefined,
  text: string,
  width: number,
  fontSize: number,
) => number;

export function stickyHeightForText(
  html: string | undefined,
  text: string,
  width: number,
  fontSize: number,
  measure: StickyMeasure,
) {
  return stickyHeightForTextHeight(
    measure(html, text, stickyContentWidth(width), fontSize),
  );
}

export function stickyHeightForTextHeight(measured: number) {
  const safe = Number.isFinite(measured) ? measured : 0;
  const total = Math.max(0, safe) + STICKY_PADDING * 2;
  return Math.max(STICKY_MIN_HEIGHT, Math.ceil(total / GRID) * GRID);
}
