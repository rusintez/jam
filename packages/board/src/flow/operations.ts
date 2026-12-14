import type { ResizeBox } from "@ui-sdk/core";
import {
  KIND_SUBTITLE,
  KIND_TITLE,
  nodeOfPort,
  seedBoxes,
  tidyAnchor,
  type Edge,
  type NodeKind,
  type NodeMeta,
} from "./engine";

type IFlowBoxState = {
  boxes: Record<string, ResizeBox>;
  meta: Record<string, NodeMeta>;
  edges: Edge[];
};

export const flowBounds = (boxes: Record<string, ResizeBox>) => {
  const values = Object.values(boxes);
  if (!values.length) return null;
  return {
    left: Math.min(...values.map(box => box.x)),
    top: Math.min(...values.map(box => box.y)),
    right: Math.max(...values.map(box => box.x + box.width)),
    bottom: Math.max(...values.map(box => box.y + box.height)),
  };
};

export const addNodePatch = (
  state: IFlowBoxState,
  kind: NodeKind,
  center: { x: number; y: number },
  sequence: number,
) => {
  const offset = (sequence % 5) * 26;
  const id = `node-${sequence}`;
  const box: ResizeBox = {
    x: Math.round(center.x - 110 + offset),
    y: Math.round(center.y - 46 + offset),
    width: 220,
    height: seedBoxes.intake.height,
  };
  return {
    id,
    boxes: { ...state.boxes, [id]: box },
    meta: {
      ...state.meta,
      [id]: {
        title: KIND_TITLE[kind],
        subtitle: KIND_SUBTITLE[kind],
        kind,
      },
    },
  };
};

export const removeSelectedPatch = (
  state: IFlowBoxState & { selected: string[]; selectedEdge: string | null },
) => {
  if (state.selectedEdge) {
    return {
      kind: "edge" as const,
      edges: state.edges.filter(
        edge => `${edge.from}->${edge.to}` !== state.selectedEdge,
      ),
    };
  }
  if (!state.selected.length) return null;
  const boxes = { ...state.boxes };
  const meta = { ...state.meta };
  for (const id of state.selected) {
    delete boxes[id];
    delete meta[id];
  }
  const edges = state.edges.filter(
    edge =>
      !state.selected.includes(nodeOfPort(edge.from)) &&
      !state.selected.includes(nodeOfPort(edge.to)),
  );
  return { kind: "nodes" as const, boxes, meta, edges };
};

const graphDepths = (ids: string[], edges: Edge[]) => {
  const depth: Record<string, number> = {};
  const parents: Record<string, string[]> = {};
  const connected = new Set<string>();
  for (const id of ids) {
    depth[id] = 0;
    parents[id] = [];
  }
  for (const edge of edges) {
    const from = nodeOfPort(edge.from);
    const to = nodeOfPort(edge.to);
    if (!(from in depth) || !(to in depth)) continue;
    connected.add(from);
    connected.add(to);
    parents[to].push(from);
  }
  return { depth, parents, connected };
};

const propagateDepths = (
  ids: string[],
  edges: Edge[],
  depth: Record<string, number>,
) => {
  for (let pass = 0; pass < ids.length; pass += 1) {
    for (const edge of edges) {
      const from = nodeOfPort(edge.from);
      const to = nodeOfPort(edge.to);
      if (from in depth && to in depth) {
        depth[to] = Math.max(depth[to], depth[from] + 1);
      }
    }
  }
};

const layoutLevels = (
  ids: string[],
  state: IFlowBoxState,
  depth: Record<string, number>,
  parents: Record<string, string[]>,
) => {
  const boxes = { ...state.boxes };
  const order = new Map(ids.map((id, index) => [id, index]));
  const levels = [...new Set(ids.map(id => depth[id]))].toSorted(
    (a, b) => a - b,
  );
  levels.forEach((level, column) => {
    const members = ids
      .filter(id => depth[id] === level)
      .toSorted(
        (a, b) =>
          tidyAnchor(a, parents, state.boxes) -
            tidyAnchor(b, parents, state.boxes) ||
          order.get(a)! - order.get(b)!,
      );
    members.forEach((id, row) => {
      boxes[id] = { ...boxes[id], x: 80 + column * 300, y: 150 + row * 150 };
    });
  });
  return boxes;
};

export const tidyBoxes = (state: IFlowBoxState) => {
  const ids = Object.keys(state.boxes);
  if (!ids.length) return null;
  const { depth, parents, connected } = graphDepths(ids, state.edges);
  propagateDepths(ids, state.edges, depth);
  let maxDepth = 0;
  for (const id of connected) maxDepth = Math.max(maxDepth, depth[id]);
  for (const id of ids) {
    if (!connected.has(id)) depth[id] = maxDepth + 1;
  }
  return layoutLevels(ids, state, depth, parents);
};
