import {
  boundsOf,
  type BoardDoc,
  type BoardObject,
  type Point,
} from "../model";
import { snap } from "./geometry";

type IClipboardState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
};

type IClipboardItem = {
  object: BoardObject;
  size: { width: number; height: number };
  position: Point;
};

type IClipboardResult = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  selected: string[];
};

const duplicateSelection = (
  state: IClipboardState,
  nextId: () => string,
): IClipboardResult | null => {
  const objects = { ...state.doc.objects };
  const sizes = { ...state.doc.sizes };
  const positions = { ...state.positions };
  const order = [...state.doc.order];
  const clones: string[] = [];
  for (const id of state.doc.order) {
    if (!state.selected.includes(id)) continue;
    const source = state.doc.objects[id];
    const size = state.doc.sizes[id];
    const position = state.positions[id];
    if (!source || !size || !position) continue;
    const cloneId = nextId();
    objects[cloneId] = { ...source, id: cloneId };
    sizes[cloneId] = { ...size };
    positions[cloneId] = {
      x: snap(position.x + 24),
      y: snap(position.y + 24),
    };
    order.push(cloneId);
    clones.push(cloneId);
  }
  if (!clones.length) return null;
  return {
    doc: { ...state.doc, objects, sizes, order },
    positions,
    selected: clones,
  };
};

const copyItems = (state: IClipboardState): IClipboardItem[] | null => {
  if (!state.selected.length) return null;
  const bounds = boundsOf(state.selected, state.doc, state.positions);
  if (!bounds) return null;
  return state.selected.flatMap(id => {
    const object = state.doc.objects[id];
    const size = state.doc.sizes[id];
    const position = state.positions[id];
    if (!object || !size || !position) return [];
    return [
      {
        object,
        size,
        position: { x: position.x - bounds.x, y: position.y - bounds.y },
      },
    ];
  });
};

const pasteItems = (
  items: IClipboardItem[],
  state: IClipboardState,
  at: Point,
  nextId: () => string,
): IClipboardResult | null => {
  if (!items.length) return null;
  const selectedBounds = boundsOf(state.selected, state.doc, state.positions);
  const width = Math.max(
    ...items.map(item => item.position.x + item.size.width),
  );
  const height = Math.max(
    ...items.map(item => item.position.y + item.size.height),
  );
  const origin = selectedBounds
    ? { x: selectedBounds.x + 24, y: selectedBounds.y + 24 }
    : { x: at.x - width / 2, y: at.y - height / 2 };
  const objects = { ...state.doc.objects };
  const sizes = { ...state.doc.sizes };
  const positions = { ...state.positions };
  const order = [...state.doc.order];
  const pasted: string[] = [];
  for (const item of items) {
    const id = nextId();
    objects[id] = { ...item.object, id };
    sizes[id] = { ...item.size };
    positions[id] = {
      x: snap(origin.x + item.position.x),
      y: snap(origin.y + item.position.y),
    };
    order.push(id);
    pasted.push(id);
  }
  return {
    doc: { ...state.doc, objects, sizes, order },
    positions,
    selected: pasted,
  };
};

export const createBoardClipboard = () => {
  let items: IClipboardItem[] = [];
  return {
    copy: (state: IClipboardState) => {
      const next = copyItems(state);
      if (next === null) return false;
      items = next;
      return items.length > 0;
    },
    duplicate: duplicateSelection,
    paste: (state: IClipboardState, at: Point, nextId: () => string) =>
      pasteItems(items, state, at, nextId),
    canPaste: () => items.length > 0,
    clear: () => {
      items = [];
    },
  };
};
