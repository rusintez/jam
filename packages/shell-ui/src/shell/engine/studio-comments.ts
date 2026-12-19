import type { IArtifactAnchor } from "@uikit/shell-api/contracts";

export type IPreviewMetrics = {
  scrollX: number;
  scrollY: number;
  scrollWidth: number;
  scrollHeight: number;
  viewportWidth: number;
  viewportHeight: number;
};

export type IPoint = { x: number; y: number };
export type ISize = { width: number; height: number };
export type ICommentDraft = {
  anchor: IArtifactAnchor;
  viewport: IPoint;
};

export const EMPTY_PREVIEW_METRICS: IPreviewMetrics = {
  scrollX: 0,
  scrollY: 0,
  scrollWidth: 0,
  scrollHeight: 0,
  viewportWidth: 0,
  viewportHeight: 0,
};

const METRIC_KEYS = [
  "scrollX",
  "scrollY",
  "scrollWidth",
  "scrollHeight",
  "viewportWidth",
  "viewportHeight",
] as const;

const nonNegative = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;

const hasDocumentMetrics = (
  metrics: IPreviewMetrics | null,
): metrics is IPreviewMetrics =>
  Boolean(
    metrics &&
    metrics.scrollWidth &&
    metrics.scrollHeight &&
    metrics.viewportWidth &&
    metrics.viewportHeight,
  );

export const parsePreviewMetrics = (value: unknown): IPreviewMetrics | null => {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (data.type !== "shell-preview:metrics") return null;
  const metrics = { ...EMPTY_PREVIEW_METRICS };
  for (const key of METRIC_KEYS) {
    const number = nonNegative(data[key]);
    if (number === null) return null;
    metrics[key] = number;
  }
  if (!metrics.viewportWidth || !metrics.viewportHeight) return null;
  return metrics;
};

export const clampPercent = (value: number) =>
  Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;

export const anchorFromViewportPoint = (
  point: IPoint,
  metrics: IPreviewMetrics,
): IArtifactAnchor => {
  const x = clampPercent(point.x);
  const y = clampPercent(point.y);
  if (!hasDocumentMetrics(metrics)) {
    return { x, y, space: "viewport" };
  }
  const contentX = (x / 100) * metrics.viewportWidth + metrics.scrollX;
  const contentY = (y / 100) * metrics.viewportHeight + metrics.scrollY;
  return {
    x: clampPercent((contentX / metrics.scrollWidth) * 100),
    y: clampPercent((contentY / metrics.scrollHeight) * 100),
    space: "document",
  };
};

export const commentPinPosition = (
  anchor: IArtifactAnchor,
  metrics: IPreviewMetrics | null,
): { left: number; top: number } | null => {
  if (anchor.x === undefined || anchor.y === undefined) return null;
  if (anchor.space !== "document" || !hasDocumentMetrics(metrics)) {
    return { left: anchor.x, top: anchor.y };
  }
  const contentX = (anchor.x / 100) * metrics.scrollWidth;
  const contentY = (anchor.y / 100) * metrics.scrollHeight;
  return {
    left: ((contentX - metrics.scrollX) / metrics.viewportWidth) * 100,
    top: ((contentY - metrics.scrollY) / metrics.viewportHeight) * 100,
  };
};

export const commentPopoverPlacement = ({
  point,
  stage,
  popover,
  gap = 10,
  margin = 8,
}: {
  point: IPoint;
  stage: ISize;
  popover: ISize;
  gap?: number;
  margin?: number;
}) => {
  const maxLeft = Math.max(margin, stage.width - popover.width - margin);
  const maxTop = Math.max(margin, stage.height - popover.height - margin);
  const right = point.x + gap + popover.width <= stage.width - margin;
  const below = point.y + gap + popover.height <= stage.height - margin;
  const left = right ? point.x + gap : point.x - gap - popover.width;
  const top = below ? point.y + gap : point.y - gap - popover.height;
  return {
    left: Math.min(maxLeft, Math.max(margin, left)),
    top: Math.min(maxTop, Math.max(margin, top)),
  };
};
