export type IViewportMetrics = {
  height: number;
  bottom: number;
};

export const viewportMetrics = (
  innerHeight: number,
  viewport?: { height: number; offsetTop?: number } | null,
): IViewportMetrics => {
  const fallbackHeight = Math.max(0, Math.round(innerHeight));
  if (!viewport || !Number.isFinite(viewport.height) || viewport.height <= 0) {
    return { height: fallbackHeight, bottom: 0 };
  }
  const height = Math.max(0, Math.round(viewport.height));
  const offsetTop = Number.isFinite(viewport.offsetTop)
    ? Math.max(0, viewport.offsetTop ?? 0)
    : 0;
  return {
    height,
    bottom: Math.max(0, Math.round(innerHeight - height - offsetTop)),
  };
};
