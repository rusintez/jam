import type { BoardDoc } from "../../model";
import { snap } from "../geometry";
import { pruneGroups } from "../dom";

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

export const nudgePatch = (
  state: {
    doc: BoardDoc;
    positions: Record<string, { x: number; y: number }>;
    selected: string[];
  },
  key: string,
  dx: number,
  dy: number,
) => {
  const ids = (
    state.selected.includes(key) && state.selected.length > 1
      ? state.selected
      : [key]
  ).filter(id => !state.doc.objects[id]?.locked);
  const positions = { ...state.positions };
  for (const id of ids) {
    const position = positions[id];
    if (!position) continue;
    positions[id] = {
      x: snap(position.x + dx),
      y: snap(position.y + dy),
    };
  }
  return { positions, selectKey: !state.selected.includes(key) };
};

export const deleteObjectsPatch = (
  doc: BoardDoc,
  positions: Record<string, { x: number; y: number }>,
  ids: string[],
) => {
  if (!ids.length) return null;
  const objects = { ...doc.objects };
  const sizes = { ...doc.sizes };
  const nextPositions = { ...positions };
  for (const id of ids) {
    delete objects[id];
    delete sizes[id];
    delete nextPositions[id];
  }
  return {
    doc: {
      ...doc,
      objects,
      sizes,
      connectors: doc.connectors.filter(
        connector =>
          !ids.includes(connector.from.objectId) &&
          !ids.includes(connector.to.objectId),
      ),
      order: doc.order.filter(id => !ids.includes(id)),
      groups: pruneGroups(doc.groups, new Set(ids)),
    },
    positions: nextPositions,
  };
};

export const groupForObject = (doc: BoardDoc, id: string) =>
  doc.groups?.find(group => group.objectIds.includes(id));

export const selectObjectTargets = (
  state: { doc: BoardDoc; selectedConnector: string | null },
  id: string,
) => {
  const group = groupForObject(state.doc, id);
  const ids = group
    ? group.objectIds.filter(item => Boolean(state.doc.objects[item]))
    : [id];
  return { selected: ids, clearConnector: Boolean(state.selectedConnector) };
};

export const toggleObjectTargets = (
  state: {
    doc: BoardDoc;
    selected: string[];
    selectedConnector: string | null;
  },
  id: string,
) => {
  const group = groupForObject(state.doc, id);
  const ids = group
    ? group.objectIds.filter(item => Boolean(state.doc.objects[item]))
    : [id];
  const allSelected = ids.every(item => state.selected.includes(item));
  const selected = allSelected
    ? state.selected.filter(item => !ids.includes(item))
    : [...new Set([...state.selected, ...ids])];
  return { selected, clearConnector: Boolean(state.selectedConnector) };
};
