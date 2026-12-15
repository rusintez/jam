import {
  FONT_SIZES,
  fontSizeOf,
  type BoardObject,
  type Point,
  type Size,
} from "../model";
import { measureTextHeight } from "../rich-text";
import { stickyHeightForText } from "../sticky-size";
import { snapImageSize } from "./dom";
import { snap } from "./geometry";
import type { ResizeHandle } from "./types";

type IImageRectInput = {
  position: Point;
  size: Size;
  handle: ResizeHandle;
  dx: number;
  dy: number;
};

const IMAGE_CHROME = 18;
const MIN_GROUP_SIZE = 40;
const MIN_ITEM_SIZE = 8;

export const resizeImageRect = ({
  position,
  size,
  handle,
  dx,
  dy,
}: IImageRectInput) => {
  const startWidth = Math.max(1, size.width - IMAGE_CHROME);
  const startHeight = Math.max(1, size.height - IMAGE_CHROME);
  const aspect = startWidth / startHeight;
  const proposedWidth = handle.includes("e")
    ? size.width + dx
    : handle.includes("w")
      ? size.width - dx
      : size.width;
  const proposedHeight = handle.includes("s")
    ? size.height + dy
    : handle.includes("n")
      ? size.height - dy
      : size.height;
  const contentWidth = Math.max(1, proposedWidth - IMAGE_CHROME);
  const contentHeight = Math.max(1, proposedHeight - IMAGE_CHROME);
  const scaleX = contentWidth / startWidth;
  const scaleY = contentHeight / startHeight;
  const dominant =
    Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY;
  const minScale = Math.max(22 / startWidth, 22 / startHeight);
  const scale = Math.max(minScale, dominant);
  const nextWidth = Math.round(startWidth * scale);
  const nextHeight = Math.max(22, Math.round(nextWidth / aspect));
  const nextSize = snapImageSize(
    nextWidth + IMAGE_CHROME,
    nextHeight + IMAGE_CHROME,
  );
  const x = snap(
    handle.includes("w")
      ? position.x + size.width - nextSize.width
      : position.x,
  );
  const y = snap(
    handle.includes("n")
      ? position.y + size.height - nextSize.height
      : position.y,
  );
  return { x, y, ...nextSize };
};

type IGroupItem = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

type IGroupInput = {
  bounds: { x: number; y: number; width: number; height: number };
  items: IGroupItem[];
  handle: ResizeHandle;
  dx: number;
  dy: number;
};

const horizontalBounds = (
  start: { x: number; width: number },
  handle: ResizeHandle,
  dx: number,
) => {
  if (handle.includes("e")) return { x: start.x, width: start.width + dx };
  if (handle.includes("w")) {
    return { x: start.x + dx, width: start.width - dx };
  }
  return { x: start.x, width: start.width };
};

const verticalBounds = (
  start: { y: number; height: number },
  handle: ResizeHandle,
  dy: number,
) => {
  if (handle.includes("s")) return { y: start.y, height: start.height + dy };
  if (handle.includes("n")) {
    return { y: start.y + dy, height: start.height - dy };
  }
  return { y: start.y, height: start.height };
};

const clampGroupBounds = (
  start: IGroupInput["bounds"],
  handle: ResizeHandle,
  box: { x: number; y: number; width: number; height: number },
) => {
  if (box.width < MIN_GROUP_SIZE) {
    if (handle.includes("w")) {
      box.x = start.x + start.width - MIN_GROUP_SIZE;
    }
    box.width = MIN_GROUP_SIZE;
  }
  if (box.height < MIN_GROUP_SIZE) {
    if (handle.includes("n")) {
      box.y = start.y + start.height - MIN_GROUP_SIZE;
    }
    box.height = MIN_GROUP_SIZE;
  }
  return {
    x: snap(box.x),
    y: snap(box.y),
    width: Math.max(MIN_GROUP_SIZE, snap(box.width)),
    height: Math.max(MIN_GROUP_SIZE, snap(box.height)),
  };
};

export const resizeGroupBounds = ({
  bounds,
  handle,
  dx,
  dy,
}: Pick<IGroupInput, "bounds" | "handle" | "dx" | "dy">) => {
  const xBox = horizontalBounds(bounds, handle, dx);
  const yBox = verticalBounds(bounds, handle, dy);
  return clampGroupBounds(bounds, handle, { ...bounds, ...xBox, ...yBox });
};

export const resizeGroupLayout = ({
  bounds,
  items,
  handle,
  dx,
  dy,
}: IGroupInput) => {
  const box = resizeGroupBounds({ bounds, handle, dx, dy });
  const sx = box.width / bounds.width;
  const sy = box.height / bounds.height;
  const positions: Record<string, Point> = {};
  const sizes: Record<string, Size> = {};
  for (const item of items) {
    positions[item.id] = {
      x: snap(box.x + (item.x - bounds.x) * sx),
      y: snap(box.y + (item.y - bounds.y) * sy),
    };
    sizes[item.id] = {
      width: Math.max(MIN_ITEM_SIZE, snap(item.width * sx)),
      height: Math.max(MIN_ITEM_SIZE, snap(item.height * sy)),
    };
  }
  return {
    positions,
    sizes,
    handleX: handle.includes("e") || handle.includes("w"),
  };
};

const stickySizeFor = (object: BoardObject, size: Size): Size => ({
  ...size,
  height: stickyHeightForText(
    object.html,
    object.text,
    size.width,
    FONT_SIZES[fontSizeOf(object)].px,
    measureTextHeight,
  ),
});

const adjustObject = (
  object: BoardObject | undefined,
  size: Size | undefined,
  horizontal: boolean,
) => {
  const nextObject =
    object?.kind === "text" && object.autoWidth
      ? { ...object, autoWidth: false }
      : object;
  const nextSize =
    object?.kind === "sticky" && horizontal && size
      ? stickySizeFor(object, size)
      : size;
  return { nextObject, nextSize };
};

export const adjustResizedObjects = (
  objects: Record<string, BoardObject>,
  sizes: Record<string, Size>,
  itemIds: string[],
  horizontal: boolean,
) => {
  const nextObjects = { ...objects };
  const nextSizes = { ...sizes };
  for (const id of itemIds) {
    const { nextObject, nextSize } = adjustObject(
      nextObjects[id],
      nextSizes[id],
      horizontal,
    );
    if (nextObject) nextObjects[id] = nextObject;
    if (nextSize) nextSizes[id] = nextSize;
  }
  return { objects: nextObjects, sizes: nextSizes };
};
