import type { BoardDoc, Point } from "./model";

export type ArrangeMode =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "distribute-x"
  | "distribute-y";

type ArrangeItem = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

const sum = (items: ArrangeItem[], key: "width" | "height") =>
  items.reduce((total, item) => total + item[key], 0);

const distribute = (
  items: ArrangeItem[],
  positions: Record<string, Point>,
  axis: "x" | "y",
) => {
  const start = Math.min(...items.map(item => item[axis]));
  const end = Math.max(
    ...items.map(
      item => item[axis] + (axis === "x" ? item.width : item.height),
    ),
  );
  const size = axis === "x" ? "width" : "height";
  const sorted = [...items].toSorted((a, b) => a[axis] - b[axis]);
  const gap = (end - start - sum(sorted, size)) / (sorted.length - 1);
  const next = { ...positions };
  let cursor = start;
  for (const item of sorted) {
    next[item.id] = { ...positions[item.id]!, [axis]: cursor };
    cursor += item[size] + gap;
  }
  return next;
};

const align = (
  items: ArrangeItem[],
  positions: Record<string, Point>,
  mode: Exclude<ArrangeMode, "distribute-x" | "distribute-y">,
) => {
  const left = Math.min(...items.map(item => item.x));
  const top = Math.min(...items.map(item => item.y));
  const right = Math.max(...items.map(item => item.x + item.width));
  const bottom = Math.max(...items.map(item => item.y + item.height));
  const horizontal = mode === "left" || mode === "center" || mode === "right";
  const next = { ...positions };
  for (const item of items) {
    const position = positions[item.id]!;
    next[item.id] = horizontal
      ? { ...position, x: alignedX(item, mode, left, right) }
      : { ...position, y: alignedY(item, mode, top, bottom) };
  }
  return next;
};

const alignedX = (
  item: ArrangeItem,
  mode: string,
  left: number,
  right: number,
) => {
  if (mode === "left") return left;
  if (mode === "right") return right - item.width;
  return (left + right) / 2 - item.width / 2;
};

const alignedY = (
  item: ArrangeItem,
  mode: string,
  top: number,
  bottom: number,
) => {
  if (mode === "top") return top;
  if (mode === "bottom") return bottom - item.height;
  return (top + bottom) / 2 - item.height / 2;
};

export function arrangePositions(
  ids: string[],
  doc: BoardDoc,
  positions: Record<string, Point>,
  mode: ArrangeMode,
): Record<string, Point> | null {
  const items: ArrangeItem[] = ids.flatMap(id => {
    const position = positions[id];
    const size = doc.sizes[id];
    return position && size ? [{ id, ...position, ...size }] : [];
  });
  const distributing = mode.startsWith("distribute");
  if (items.length < (distributing ? 3 : 2)) return null;
  if (mode === "distribute-x") return distribute(items, positions, "x");
  if (mode === "distribute-y") return distribute(items, positions, "y");
  return align(items, positions, mode);
}
