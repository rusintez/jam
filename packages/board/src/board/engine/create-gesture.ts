import { MIN_SIZE, type ObjectKind, type Point } from "../model";
import { snap } from "./geometry";

type ICreateInput = {
  kind: ObjectKind;
  start: Point;
  point: Point;
  shiftKey: boolean;
};

const isSquareKind = (kind: ObjectKind) =>
  kind === "rect" || kind === "ellipse" || kind === "diamond";

export const createDraftBounds = ({
  kind,
  start,
  point,
  shiftKey,
}: ICreateInput) => {
  const minWidth = snap(MIN_SIZE[kind].width);
  const minHeight = snap(MIN_SIZE[kind].height);
  const rawWidth = Math.max(minWidth, snap(Math.abs(point.x - start.x)));
  const rawHeight = Math.max(minHeight, snap(Math.abs(point.y - start.y)));
  const equal = shiftKey && isSquareKind(kind);
  const size = Math.max(rawWidth, rawHeight);
  const width = equal ? size : rawWidth;
  const height = equal ? size : rawHeight;
  const x = snap(
    equal
      ? point.x < start.x
        ? start.x - size
        : start.x
      : Math.min(start.x, point.x),
  );
  const y = snap(
    equal
      ? point.y < start.y
        ? start.y - size
        : start.y
      : Math.min(start.y, point.y),
  );
  return { x, y, width, height };
};
