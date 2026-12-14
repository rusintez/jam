import {
  DEFAULT_SIZE,
  MIN_SIZE,
  colorForKind,
  type BoardObject,
  type ObjectKind,
  type Point,
  type Size,
} from "../model";
import { snap } from "./geometry";

type ICreateContent = {
  text?: string;
  html?: string;
  size?: Size;
  autoWidth?: boolean;
};

type ICreateInput = {
  kind: ObjectKind;
  point: Point;
  bounds?: { x: number; y: number; width: number; height: number };
  content?: ICreateContent;
  id: string;
};

const initialSize = (
  kind: ObjectKind,
  raw: Size,
  bounds: ICreateInput["bounds"],
): Size => {
  if (bounds) {
    const minWidth = snap(MIN_SIZE[kind].width);
    const minHeight = snap(MIN_SIZE[kind].height);
    return {
      width: Math.max(minWidth, snap(bounds.width)),
      height: Math.max(minHeight, snap(bounds.height)),
    };
  }
  if (kind === "image") {
    return {
      width: Math.max(40, raw.width),
      height: Math.max(40, raw.height),
    };
  }
  return { width: snap(raw.width), height: snap(raw.height) };
};

const initialPosition = (
  kind: ObjectKind,
  point: Point,
  size: Size,
  bounds: ICreateInput["bounds"],
) => {
  if (bounds) return { x: snap(bounds.x), y: snap(bounds.y) };
  return {
    x: snap(kind === "text" ? point.x : point.x - size.width / 2),
    y: snap(kind === "text" ? point.y - 16 : point.y - size.height / 2),
  };
};

const objectFor = (
  kind: ObjectKind,
  id: string,
  content: ICreateContent | undefined,
): BoardObject => ({
  id,
  kind,
  text: content?.text ?? (kind === "section" ? "Section" : ""),
  html: content?.html,
  color: colorForKind(kind),
  autoWidth: content?.autoWidth ?? (kind === "text" ? true : undefined),
});

export const planObjectCreation = ({
  kind,
  point,
  bounds,
  content,
  id,
}: ICreateInput) => {
  const rawSize = content?.size ?? DEFAULT_SIZE[kind];
  const size = initialSize(kind, rawSize, bounds);
  return {
    id,
    object: objectFor(kind, id, content),
    size,
    position: initialPosition(kind, point, size, bounds),
  };
};
