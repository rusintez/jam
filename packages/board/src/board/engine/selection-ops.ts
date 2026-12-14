import type { BoardDoc } from "../model";
import { pruneGroups } from "./dom";

export const groupSelectionDoc = (
  doc: BoardDoc,
  selected: string[],
  groupId: string,
): BoardDoc | null => {
  if (selected.length < 2) return null;
  const groups = pruneGroups(doc.groups, new Set(selected));
  groups.push({ id: groupId, objectIds: [...selected] });
  return { ...doc, groups };
};

export const ungroupSelectionDoc = (
  doc: BoardDoc,
  selected: string[],
): BoardDoc | null => {
  if (!doc.groups?.length) return null;
  const groups = doc.groups.filter(
    group => !group.objectIds.some(id => selected.includes(id)),
  );
  if (groups.length === doc.groups.length) return null;
  return { ...doc, groups };
};

type ReorderDirection = "forward" | "front" | "backward" | "back";

const stepForward = (order: string[], selected: Set<string>) => {
  for (let i = order.length - 2; i >= 0; i -= 1) {
    if (selected.has(order[i]) && !selected.has(order[i + 1])) {
      [order[i], order[i + 1]] = [order[i + 1], order[i]];
    }
  }
};

const stepBackward = (order: string[], selected: Set<string>) => {
  for (let i = 1; i < order.length; i += 1) {
    if (selected.has(order[i]) && !selected.has(order[i - 1])) {
      [order[i], order[i - 1]] = [order[i - 1], order[i]];
    }
  }
};

export const reorderSelectionDoc = (
  doc: BoardDoc,
  selected: string[],
  direction: ReorderDirection,
): BoardDoc | null => {
  if (!selected.length) return null;
  const set = new Set(selected);
  let order = [...doc.order];
  if (direction === "front") {
    order = [
      ...order.filter(id => !set.has(id)),
      ...order.filter(id => set.has(id)),
    ];
  } else if (direction === "back") {
    order = [
      ...order.filter(id => set.has(id)),
      ...order.filter(id => !set.has(id)),
    ];
  } else if (direction === "forward") {
    stepForward(order, set);
  } else {
    stepBackward(order, set);
  }
  if (order.every((id, index) => id === doc.order[index])) return null;
  return { ...doc, order };
};
