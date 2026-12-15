import { zBoardSnapshot } from "../index";
import type { BoardSnapshot } from "./schema";

export const previousSnapshot = (value?: BoardSnapshot | null) =>
  value ? zBoardSnapshot.parse(value) : null;

export const baseRevision = (
  previous: BoardSnapshot | null,
  rev: number,
  baseRev?: number,
) => (previous ? (baseRev ?? rev - 1) : 0);

export const titleDelta = (
  previous: BoardSnapshot | null,
  current: BoardSnapshot,
) =>
  previous && previous.doc.title !== current.doc.title
    ? [previous.doc.title, current.doc.title]
    : undefined;
