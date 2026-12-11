type Bounds = { x: number; y: number; width: number; height: number };

export function thumbnailFit(
  bounds: Bounds,
  width: number,
  height: number,
  padding = 32,
) {
  if (!width || !height) return { zoom: 1, x: 0, y: 0 };
  const roomX = Math.max(1, width - padding * 2);
  const roomY = Math.max(1, height - padding * 2);
  const zoom = Math.min(
    roomX / Math.max(bounds.width, 1),
    roomY / Math.max(bounds.height, 1),
    1,
  );
  return {
    zoom,
    x: width / 2 - (bounds.x + bounds.width / 2) * zoom,
    y: height / 2 - (bounds.y + bounds.height / 2) * zoom,
  };
}
