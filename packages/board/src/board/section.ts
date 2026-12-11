import type { BoardDoc, Point } from "./model";

type Box = { x: number; y: number; width: number; height: number };

const centerInside = (
  box: Box,
  position: Point,
  size: { width: number; height: number },
) => {
  const x = position.x + size.width / 2;
  const y = position.y + size.height / 2;
  return (
    x >= box.x &&
    x <= box.x + box.width &&
    y >= box.y &&
    y <= box.y + box.height
  );
};

export const sectionContents = (
  sectionId: string,
  doc: BoardDoc,
  positions: Record<string, Point>,
) => {
  const origin = positions[sectionId];
  const size = doc.sizes[sectionId];
  if (!origin || !size) return [];
  const box = { ...origin, ...size };
  return doc.order.filter(id => {
    if (id === sectionId) return false;
    const object = doc.objects[id];
    const position = positions[id];
    const objectSize = doc.sizes[id];
    if (!object || object.kind === "section" || !position || !objectSize) {
      return false;
    }
    return centerInside(box, position, objectSize);
  });
};
