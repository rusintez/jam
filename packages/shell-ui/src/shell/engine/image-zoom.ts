export type IImagePoint = { x: number; y: number };
export type IImageSize = { width: number; height: number };
export type IImageTransform = { scale: number; x: number; y: number };

export const IMAGE_MIN_SCALE = 1;
export const IMAGE_MAX_SCALE = 6;
export const INITIAL_IMAGE_TRANSFORM: IImageTransform = {
  scale: 1,
  x: 0,
  y: 0,
};

const clampNumber = (value: number, min: number, max: number) => {
  const clamped = Math.min(max, Math.max(min, value));
  return clamped === 0 ? 0 : clamped;
};

export const pointDistance = (a: IImagePoint, b: IImagePoint) =>
  Math.hypot(a.x - b.x, a.y - b.y);

export const pointMidpoint = (a: IImagePoint, b: IImagePoint): IImagePoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

export const wheelZoomFactor = (deltaY: number) =>
  Math.exp(-clampNumber(deltaY, -600, 600) * 0.0015);

export const fitImageSize = (
  image: IImageSize,
  viewport: IImageSize,
): IImageSize => {
  if (image.width <= 0 || image.height <= 0) return { width: 0, height: 0 };
  const fit = Math.min(
    viewport.width / image.width,
    viewport.height / image.height,
    1,
  );
  return {
    width: image.width * Math.max(0, fit),
    height: image.height * Math.max(0, fit),
  };
};

export const clampImageTransform = (
  transform: IImageTransform,
  viewport: IImageSize,
  image: IImageSize,
): IImageTransform => {
  const scale = clampNumber(transform.scale, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  if (viewport.width <= 0 || viewport.height <= 0 || image.width <= 0) {
    return { scale, x: 0, y: 0 };
  }
  const fitted = fitImageSize(image, viewport);
  const maxX = Math.max(0, (fitted.width * scale - viewport.width) / 2);
  const maxY = Math.max(0, (fitted.height * scale - viewport.height) / 2);
  return {
    scale,
    x: clampNumber(transform.x, -maxX, maxX),
    y: clampNumber(transform.y, -maxY, maxY),
  };
};

export const zoomImageAt = (
  transform: IImageTransform,
  viewport: IImageSize,
  image: IImageSize,
  nextScale: number,
  focal: IImagePoint,
): IImageTransform => {
  if (transform.scale <= 0) return transform;
  const scale = clampNumber(nextScale, IMAGE_MIN_SCALE, IMAGE_MAX_SCALE);
  const ratio = scale / transform.scale;
  return clampImageTransform(
    {
      scale,
      x: transform.x * ratio + focal.x * (1 - ratio),
      y: transform.y * ratio + focal.y * (1 - ratio),
    },
    viewport,
    image,
  );
};

export const panImageBy = (
  transform: IImageTransform,
  viewport: IImageSize,
  image: IImageSize,
  dx: number,
  dy: number,
): IImageTransform =>
  clampImageTransform(
    { ...transform, x: transform.x + dx, y: transform.y + dy },
    viewport,
    image,
  );

export const pinchImage = (
  start: IImageTransform,
  startMid: IImagePoint,
  currentMid: IImagePoint,
  ratio: number,
  viewport: IImageSize,
  image: IImageSize,
): IImageTransform => {
  const targetScale = clampNumber(
    start.scale * ratio,
    IMAGE_MIN_SCALE,
    IMAGE_MAX_SCALE,
  );
  const actualRatio = start.scale > 0 ? targetScale / start.scale : 1;
  return clampImageTransform(
    {
      scale: targetScale,
      x: start.x * actualRatio + currentMid.x - startMid.x * actualRatio,
      y: start.y * actualRatio + currentMid.y - startMid.y * actualRatio,
    },
    viewport,
    image,
  );
};
