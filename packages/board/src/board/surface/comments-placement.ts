import type { CommentThread } from "../comments";
import type { Point, Size } from "../model";

export type ICommentDraft = {
  x: number;
  y: number;
  objectId?: string;
  offsetX?: number;
  offsetY?: number;
};

export type ICommentPlacementSource = {
  order: string[];
  positions: Record<string, Point>;
  sizes: Record<string, Size>;
};

export type ICommentFocusPanArgs = {
  screen: Point;
  commentsOpen: boolean;
  viewportWidth: number;
  viewportHeight: number;
};

export const placeCommentThreads = (
  threads: CommentThread[],
  positions: Record<string, Point>,
): CommentThread[] =>
  threads.map(thread => {
    if (!thread.objectId) return thread;
    const position = positions[thread.objectId];
    if (!position || thread.offsetX === null || thread.offsetY === null) {
      return thread;
    }
    return {
      ...thread,
      x: position.x + thread.offsetX,
      y: position.y + thread.offsetY,
    };
  });

const hitObject = (
  point: Point,
  source: ICommentPlacementSource,
  id: string,
) => {
  const position = source.positions[id];
  const size = source.sizes[id];
  if (!position || !size) return false;
  return (
    point.x >= position.x &&
    point.x <= position.x + size.width &&
    point.y >= position.y &&
    point.y <= position.y + size.height
  );
};

export const commentDraftAt = (
  point: Point,
  source: ICommentPlacementSource,
): ICommentDraft => {
  const objectId = source.order.reduceRight<string | undefined>((found, id) => {
    if (found) return found;
    return hitObject(point, source, id) ? id : undefined;
  }, undefined);
  const position = objectId ? source.positions[objectId] : null;
  return {
    x: point.x,
    y: point.y,
    objectId,
    offsetX: position ? point.x - position.x : undefined,
    offsetY: position ? point.y - position.y : undefined,
  };
};

export const commentFocusPan = ({
  screen,
  commentsOpen,
  viewportWidth,
  viewportHeight,
}: ICommentFocusPanArgs) => {
  const left = commentsOpen ? 350 : 100;
  const right = 100;
  let dx = 0;
  let dy = 0;
  if (screen.x < left) dx = left - screen.x;
  if (screen.x > viewportWidth - right) dx = viewportWidth - right - screen.x;
  if (screen.y < 100) dy = 100 - screen.y;
  if (screen.y > viewportHeight - 120) {
    dy = viewportHeight - 120 - screen.y;
  }
  return { dx, dy };
};
