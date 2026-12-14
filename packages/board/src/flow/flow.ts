import {
  createChange,
  createConnect,
  createLasso,
  createPopup,
  createResize,
  createSelection,
  createViewport,
  definePrimitive,
  popupState,
  type ConnectDraft,
  type LassoDraft,
  type ResizeDraft,
  type Viewport,
} from "@ui-sdk/core";
import { popoverPreset } from "@ui-sdk/core/popover";

export type { ResizeBox } from "@ui-sdk/core";

import {
  edgeKey,
  leadsTo,
  nodeOfPort,
  seedBoxes,
  seedEdges,
  seedMeta,
  sideOfPort,
  type EdgeStyle,
  type NodeKind,
} from "./engine";
import { createFlowSlots } from "./slots";
import {
  addNodePatch,
  flowBounds,
  removeSelectedPatch,
  tidyBoxes,
} from "./operations";
export type { NodeKind, NodeMeta, Edge, EdgeStyle } from "./engine";
export {
  KIND_LABEL,
  seedBoxes,
  seedMeta,
  seedEdges,
  nodeOfPort,
  sideOfPort,
  edgeKey,
  portPoint,
  connectorPath,
  connectorMidpoint,
  edgePath,
  edgeMidpoint,
} from "./engine";

const flowPrimitive = definePrimitive({
  name: "flow",
  state: () => ({
    ...popupState({}),
    viewport: { x: 0, y: 0, zoom: 1 } as Viewport,
    boxes: { ...seedBoxes },
    meta: { ...seedMeta },
    selected: [] as string[],
    edges: [...seedEdges],
    selectedEdge: null as string | null,
    draft: null as ResizeDraft | null,
    lasso: null as LassoDraft | null,
    connecting: null as ConnectDraft | null,
  }),
  live: ["viewport"],
  api: context => {
    const change = createChange(context);
    let nextId = 1;

    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("frame") ?? null,
      minZoom: () => 0.2,
      maxZoom: () => 2.5,
    });

    const clearEdgeSelection = () => {
      if (context.store.get().selectedEdge) {
        change("selectedEdge", null, { reason: "select" });
      }
    };

    const resize = createResize(context, {
      boxes: state => state.boxes,
      draft: "draft",
      set: (value, details) => change("boxes", value, details),
      min: () => ({ width: 168, height: 76 }),
      max: () => ({ width: 360, height: 200 }),
      step: () => 8,
      largeStep: () => 64,
      label: key => context.store.get().meta[key]?.title,
    });

    const selection = createSelection(context, {
      key: "selected",
      set: (value, details) => {
        clearEdgeSelection();
        return change("selected", value, details);
      },
      order: () => Object.keys(context.store.get().boxes),
      multiple: () => true,
      selectable: key => key in context.store.get().boxes,
    });

    const lasso = createLasso(context, {
      slot: "node",
      draft: "lasso",
      selected: () => context.store.get().selected,
      set: (keys, details) => {
        clearEdgeSelection();
        return change("selected", keys, details);
      },
    });

    const connect = createConnect(context, {
      slot: "port",
      draft: "connecting",
      point: (x, y) => viewport.toCanvas(x, y),
      canConnect: (from, to) => {
        const { edges } = context.store.get();
        const fromNode = nodeOfPort(from);
        const toNode = nodeOfPort(to);
        return (
          sideOfPort(from) === "out" &&
          sideOfPort(to) === "in" &&
          fromNode !== toNode &&
          !leadsTo(toNode, fromNode, edges)
        );
      },
      connect: (from, to, details) => {
        const { edges, selectedEdge } = context.store.get();
        const next = [...edges.filter(edge => edge.to !== to), { from, to }];
        const applied = change("edges", next, details);
        if (
          applied &&
          selectedEdge &&
          !next.some(edge => edgeKey(edge) === selectedEdge)
        ) {
          change("selectedEdge", null, { reason: "connect" });
        }
        return applied;
      },
      label: port => context.store.get().meta[nodeOfPort(port)]?.title ?? port,
    });

    const popup = createPopup(context, { preset: popoverPreset });
    const closeMenu = () => {
      (popup as unknown as { close: () => void }).close();
    };

    const fitAll = () => {
      const bounds = flowBounds(context.store.get().boxes);
      if (!bounds) {
        viewport.setViewport({ x: 0, y: 0, zoom: 1 }, { reason: "imperative" });
        return;
      }
      viewport.fit(bounds, {
        padding: { top: 120, right: 90, bottom: 120, left: 90 },
      });
    };

    const addNode = (kind: NodeKind = "tool") => {
      const state = context.store.get();
      const frame = context.element("frame");
      const rect = frame?.getBoundingClientRect();
      const center = rect
        ? viewport.toCanvas(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          )
        : { x: 400, y: 300 };
      const patch = addNodePatch(state, kind, center, nextId);
      nextId += 1;
      change("boxes", patch.boxes, { reason: "add-node" });
      change("meta", patch.meta, { reason: "add-node" });
      clearEdgeSelection();
      change("selected", [patch.id], { reason: "add-node" });
    };

    const removeSelected = () => {
      const patch = removeSelectedPatch(context.store.get());
      if (!patch) return;
      if (patch.kind === "edge") {
        change("edges", patch.edges, { reason: "delete" });
        change("selectedEdge", null, { reason: "delete" });
        return;
      }
      change("boxes", patch.boxes, { reason: "delete" });
      change("meta", patch.meta, { reason: "delete" });
      change("edges", patch.edges, { reason: "delete" });
      change("selected", [], { reason: "delete" });
    };

    const clearSelection = () => {
      const state = context.store.get();
      if (state.selected.length) {
        change("selected", [], { reason: "clear" });
      }
      if (state.selectedEdge) {
        change("selectedEdge", null, { reason: "clear" });
      }
    };

    const selectEdge = (id: string | null) => {
      change("selectedEdge", id, { reason: "edge-press" });
      if (id) change("selected", [], { reason: "edge-press" });
    };

    const setEdgeStyle = (style: EdgeStyle) => {
      const state = context.store.get();
      if (!state.selectedEdge) return;
      change(
        "edges",
        state.edges.map(edge =>
          edgeKey(edge) === state.selectedEdge ? { ...edge, style } : edge,
        ),
        { reason: "edge-style" },
      );
    };

    const tidy = () => {
      const boxes = tidyBoxes(context.store.get());
      if (!boxes) return;
      change("boxes", boxes, { reason: "tidy" });
      requestAnimationFrame(() => fitAll());
    };

    const reset = () => {
      change("boxes", { ...seedBoxes }, { reason: "reset" });
      change("meta", { ...seedMeta }, { reason: "reset" });
      change("edges", [...seedEdges], { reason: "reset" });
      change("selected", [], { reason: "reset" });
      change("selectedEdge", null, { reason: "reset" });
      requestAnimationFrame(() => fitAll());
    };

    const run = (action: string) => {
      switch (action) {
        case "add":
          addNode("tool");
          break;
        case "zoom-in":
          viewport.zoomBy(1.2);
          break;
        case "zoom-out":
          viewport.zoomBy(1 / 1.2);
          break;
        case "fit":
          fitAll();
          break;
        case "tidy":
          tidy();
          break;
        case "delete":
          removeSelected();
          break;
        case "reset":
          reset();
          break;
      }
    };

    const startConnection = (key: string) => {
      connect.start(`${key}:out`);
    };

    return {
      ...popup,
      closeMenu,
      viewport,
      resize,
      selection,
      lasso,
      connect,
      addNode,
      removeSelected,
      clearSelection,
      selectEdge,
      setEdgeStyle,
      fitAll,
      tidy,
      reset,
      run,
      startConnection,
    };
  },
  slots: slot => createFlowSlots(slot),
});

export const flow = flowPrimitive;
