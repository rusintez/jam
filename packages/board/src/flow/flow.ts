import {
  createChange,
  createConnect,
  createLasso,
  createPopup,
  createResize,
  createSelection,
  createViewport,
  css,
  definePrimitive,
  live,
  popupContent,
  popupState,
  popupTrigger,
  type ConnectDraft,
  type LassoDraft,
  type ResizeBox,
  type ResizeDraft,
  type ResizeHandle,
  type Viewport,
} from "@ui-sdk/core";
import { popoverPreset } from "@ui-sdk/core/popover";

export type { ResizeBox } from "@ui-sdk/core";

export type NodeKind = "trigger" | "tool" | "agent" | "human" | "output";

export type NodeMeta = {
  title: string;
  subtitle: string;
  kind: NodeKind;
};

export type Edge = { from: string; to: string; style?: EdgeStyle };

export const KIND_LABEL: Record<NodeKind, string> = {
  trigger: "Trigger",
  tool: "Tool",
  agent: "Agent",
  human: "Human",
  output: "Output",
};

const KIND_SUBTITLE: Record<NodeKind, string> = {
  trigger: "Webhook",
  tool: "HTTP request",
  agent: "Model call",
  human: "Approval",
  output: "Save result",
};

const KIND_TITLE: Record<NodeKind, string> = {
  trigger: "New trigger",
  tool: "New tool",
  agent: "New agent",
  human: "New review",
  output: "New output",
};

export const seedBoxes: Record<string, ResizeBox> = {
  intake: { x: 80, y: 280, width: 220, height: 92 },
  lookup: { x: 380, y: 280, width: 220, height: 92 },
  draft: { x: 680, y: 150, width: 220, height: 92 },
  review: { x: 980, y: 150, width: 220, height: 92 },
  send: { x: 1280, y: 150, width: 220, height: 92 },
  log: { x: 1280, y: 430, width: 220, height: 92 },
};

export const seedMeta: Record<string, NodeMeta> = {
  intake: { title: "New order", subtitle: "Webhook", kind: "trigger" },
  lookup: { title: "Find customer", subtitle: "CRM lookup", kind: "tool" },
  draft: { title: "Draft reply", subtitle: "GPT-5 mini", kind: "agent" },
  review: { title: "Human review", subtitle: "Approval step", kind: "human" },
  send: { title: "Send email", subtitle: "Postmark", kind: "tool" },
  log: { title: "Log outcome", subtitle: "Warehouse", kind: "output" },
};

export const seedEdges: Edge[] = [
  { from: "intake:out", to: "lookup:in" },
  { from: "lookup:out", to: "draft:in" },
  { from: "draft:out", to: "review:in" },
  { from: "review:out", to: "send:in" },
  { from: "review:out", to: "log:in" },
];

export const nodeOfPort = (port: string) =>
  port.slice(0, port.lastIndexOf(":"));
export const sideOfPort = (port: string) =>
  port.slice(port.lastIndexOf(":") + 1);
export const edgeKey = (edge: Edge) => `${edge.from}->${edge.to}`;

export function portPoint(box: ResizeBox, side: "in" | "out") {
  return {
    x: side === "in" ? box.x : box.x + box.width,
    y: box.y + box.height / 2,
  };
}

export type EdgeStyle = "straight" | "curve" | "elbow";

type Point = { x: number; y: number };

function curveControls(a: Point, b: Point) {
  if (b.x < a.x + 24) {
    const dy = Math.max(48, Math.abs(b.y - a.y) * 0.55);
    return {
      c1: { x: a.x, y: a.y + dy },
      c2: { x: b.x, y: b.y - dy },
    };
  }
  const bend = Math.max(56, Math.abs(b.x - a.x) * 0.45);
  return {
    c1: { x: a.x + bend, y: a.y },
    c2: { x: b.x - bend, y: b.y },
  };
}

function elbowPoints(a: Point, b: Point): Point[] {
  if (b.x > a.x + 64) {
    const midX = a.x + (b.x - a.x) / 2;
    return [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b];
  }
  const outX = Math.max(a.x, b.x) + 44;
  const inX = b.x - 44;
  const midY = Math.abs(b.y - a.y) < 24 ? a.y + 56 : (a.y + b.y) / 2;
  return [
    a,
    { x: outX, y: a.y },
    { x: outX, y: midY },
    { x: inX, y: midY },
    { x: inX, y: b.y },
    b,
  ];
}

function roundedPath(points: Point[], radius = 8) {
  const last = points[points.length - 1];
  if (points.length < 3) {
    return `M ${points[0].x} ${points[0].y} L ${last.x} ${last.y}`;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const point = points[index];
    const previous = points[index - 1];
    const next = points[index + 1];
    const inLength = Math.hypot(point.x - previous.x, point.y - previous.y);
    const outLength = Math.hypot(next.x - point.x, next.y - point.y);
    const corner = Math.min(radius, inLength / 2, outLength / 2);
    if (corner < 0.5) {
      d += ` L ${point.x} ${point.y}`;
      continue;
    }
    const startX = point.x + ((previous.x - point.x) / inLength) * corner;
    const startY = point.y + ((previous.y - point.y) / inLength) * corner;
    const endX = point.x + ((next.x - point.x) / outLength) * corner;
    const endY = point.y + ((next.y - point.y) / outLength) * corner;
    d += ` L ${startX} ${startY} Q ${point.x} ${point.y} ${endX} ${endY}`;
  }
  return `${d} L ${last.x} ${last.y}`;
}

function polylineMidpoint(points: Point[]) {
  const segments = points.slice(1).map((point, index) => {
    const previous = points[index];
    return {
      from: previous,
      to: point,
      length: Math.hypot(point.x - previous.x, point.y - previous.y),
    };
  });
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  let remaining = total / 2;
  for (const segment of segments) {
    if (remaining <= segment.length && segment.length > 0) {
      const t = remaining / segment.length;
      return {
        x: segment.from.x + (segment.to.x - segment.from.x) * t,
        y: segment.from.y + (segment.to.y - segment.from.y) * t,
      };
    }
    remaining -= segment.length;
  }
  return points[points.length - 1];
}

export function connectorPath(a: Point, b: Point, style: EdgeStyle = "curve") {
  if (style === "straight") {
    return `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
  }
  if (style === "elbow") {
    return roundedPath(elbowPoints(a, b));
  }
  const { c1, c2 } = curveControls(a, b);
  return `M ${a.x} ${a.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`;
}

export function connectorMidpoint(
  a: Point,
  b: Point,
  style: EdgeStyle = "curve",
) {
  if (style === "straight") {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  if (style === "elbow") {
    return polylineMidpoint(elbowPoints(a, b));
  }
  const { c1, c2 } = curveControls(a, b);
  return {
    x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8,
    y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8,
  };
}

export function edgePath(
  from: ResizeBox,
  to: ResizeBox,
  style: EdgeStyle = "curve",
) {
  return connectorPath(portPoint(from, "out"), portPoint(to, "in"), style);
}

export function edgeMidpoint(
  from: ResizeBox,
  to: ResizeBox,
  style: EdgeStyle = "curve",
) {
  return connectorMidpoint(portPoint(from, "out"), portPoint(to, "in"), style);
}

const leadsTo = (start: string, target: string, edges: Edge[]): boolean => {
  const seen = new Set<string>();
  const walk = (node: string): boolean => {
    if (node === target) return true;
    if (seen.has(node)) return false;
    seen.add(node);
    return edges
      .filter(edge => nodeOfPort(edge.from) === node)
      .some(edge => walk(nodeOfPort(edge.to)));
  };
  return walk(start);
};

const tidyAnchor = (
  id: string,
  parents: Record<string, string[]>,
  boxes: Record<string, ResizeBox>,
) => {
  const from = parents[id];
  if (!from.length) return boxes[id].y;
  const total = from.reduce((sum, parent) => sum + boxes[parent].y, 0);
  return total / from.length;
};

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
      const boxes = Object.values(context.store.get().boxes);
      if (!boxes.length) {
        viewport.setViewport({ x: 0, y: 0, zoom: 1 }, { reason: "imperative" });
        return;
      }
      const left = Math.min(...boxes.map(box => box.x));
      const top = Math.min(...boxes.map(box => box.y));
      const right = Math.max(...boxes.map(box => box.x + box.width));
      const bottom = Math.max(...boxes.map(box => box.y + box.height));
      viewport.fit(
        { left, top, right, bottom },
        { padding: { top: 120, right: 90, bottom: 120, left: 90 } },
      );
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
      const offset = (nextId % 5) * 26;
      const id = `node-${nextId++}`;
      const box: ResizeBox = {
        x: Math.round(center.x - 110 + offset),
        y: Math.round(center.y - 46 + offset),
        width: 220,
        height: seedBoxes.intake.height,
      };
      change("boxes", { ...state.boxes, [id]: box }, { reason: "add-node" });
      change(
        "meta",
        {
          ...state.meta,
          [id]: {
            title: KIND_TITLE[kind],
            subtitle: KIND_SUBTITLE[kind],
            kind,
          },
        },
        { reason: "add-node" },
      );
      clearEdgeSelection();
      change("selected", [id], { reason: "add-node" });
    };

    const removeSelected = () => {
      const state = context.store.get();
      if (state.selectedEdge) {
        change(
          "edges",
          state.edges.filter(edge => edgeKey(edge) !== state.selectedEdge),
          { reason: "delete" },
        );
        change("selectedEdge", null, { reason: "delete" });
        return;
      }
      if (!state.selected.length) return;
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
      change("boxes", boxes, { reason: "delete" });
      change("meta", meta, { reason: "delete" });
      change("edges", edges, { reason: "delete" });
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
      const state = context.store.get();
      const ids = Object.keys(state.boxes);
      if (!ids.length) return;

      const depth: Record<string, number> = {};
      const parents: Record<string, string[]> = {};
      const connected = new Set<string>();
      for (const id of ids) {
        depth[id] = 0;
        parents[id] = [];
      }
      for (const edge of state.edges) {
        const from = nodeOfPort(edge.from);
        const to = nodeOfPort(edge.to);
        if (!(from in depth) || !(to in depth)) continue;
        connected.add(from);
        connected.add(to);
        parents[to].push(from);
      }
      for (let pass = 0; pass < ids.length; pass += 1) {
        for (const edge of state.edges) {
          const from = nodeOfPort(edge.from);
          const to = nodeOfPort(edge.to);
          if (from in depth && to in depth) {
            depth[to] = Math.max(depth[to], depth[from] + 1);
          }
        }
      }
      let maxDepth = 0;
      for (const id of connected) maxDepth = Math.max(maxDepth, depth[id]);
      for (const id of ids) {
        if (!connected.has(id)) depth[id] = maxDepth + 1;
      }

      const levels = [...new Set(ids.map(id => depth[id]))].toSorted(
        (a, b) => a - b,
      );
      const boxes = { ...state.boxes };
      const order = new Map(ids.map((id, index) => [id, index]));
      levels.forEach((level, column) => {
        const members = ids.filter(id => depth[id] === level);
        members.sort(
          (a, b) =>
            tidyAnchor(a, parents, state.boxes) -
              tidyAnchor(b, parents, state.boxes) ||
            order.get(a)! - order.get(b)!,
        );
        members.forEach((id, row) => {
          boxes[id] = {
            ...boxes[id],
            x: 80 + column * 300,
            y: 150 + row * 150,
          };
        });
      });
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
  slots: slot => ({
    root: slot({
      state: state => state,
      attrs: () => ({ "data-flow": "" }),
    }),
    frame: slot({
      role: "region",
      attrs: () => ({
        tabindex: "0",
        "aria-label":
          "Flow canvas. Drag to select, space-drag to pan, scroll to pan, control-scroll to zoom.",
        style: css({
          position: "relative",
          overflow: "clip",
          "touch-action": "none",
          width: "100%",
          height: "100%",
          outline: "none",
        }),
      }),
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        pointerdown: (event, { el, api }) => {
          if (event.target === el && event.button === 0) {
            api.lasso.pointerdown(event, el!);
          }
        },
        keydown: (event, { api }) => {
          if (api.connect.keydown(event)) return;
          if (event.key === "Escape") {
            api.clearSelection();
            return;
          }
          if (event.key === "Delete" || event.key === "Backspace") {
            event.preventDefault();
            api.removeSelected();
            return;
          }
          if (
            (event.metaKey || event.ctrlKey) &&
            event.key.toLowerCase() === "a"
          ) {
            event.preventDefault();
            api.selection.toggleAll({ reason: "select-all", event });
            return;
          }
          api.viewport.keydown(event);
        },
        click: (event, { el, api }) => {
          if (event.target === el) api.clearSelection();
        },
      },
      bind: (el, { api }) => {
        const stopPan = api.viewport.bindPan(el);
        const frame = requestAnimationFrame(() => api.fitAll());
        return () => {
          stopPan();
          cancelAnimationFrame(frame);
        };
      },
    }),
    grid: slot({
      attrs: () => ({
        "aria-hidden": "true",
        style: css({
          position: "absolute",
          inset: "0",
          "pointer-events": "none",
        }),
      }),
      live: live((_state, { api }) => {
        const { x, y, zoom } = api.viewport.get();
        const size = 24 * zoom;
        return {
          style: `background-position:${x}px ${y}px;background-size:${size}px ${size}px`,
        };
      }),
    }),
    world: slot({
      attrs: () => ({
        style: css({
          position: "absolute",
          left: "0",
          top: "0",
          "pointer-events": "none",
        }),
      }),
      live: live((state, { api }) => ({ style: api.viewport.style(state) })),
    }),
    node: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { key, api }) => ({
        style: api.resize.boxStyle(state, key),
        tabindex: "0",
        "data-selected": state.selected.includes(key) ? "" : undefined,
        "data-kind": state.meta[key]?.kind,
        "aria-label": state.meta[key]
          ? `${state.meta[key].title}, ${KIND_LABEL[state.meta[key].kind]} node`
          : "Flow node",
      }),
      live: live((state, { key, api }) => ({
        style: api.resize.style(state, key),
        "data-lassoed": api.lasso.touches(state, key) ? "" : undefined,
      })),
      on: {
        pointerdown: (event, { el, api, key }) => {
          if (event.button !== 0) return;
          const details = { reason: "node-press", event };
          if (event.shiftKey) {
            api.selection.extend(key, {
              ...details,
              from: api.selection.anchor() ?? undefined,
            });
          } else if (event.metaKey || event.ctrlKey) {
            api.selection.toggle(key, details);
          } else if (!api.selection.isSelected(key)) {
            api.selection.choose(key, details);
          }
          el?.focus({ preventScroll: true });
          api.resize.pointerdown(event, key, "move", el!);
        },
        keydown: (event, { api, key }) => {
          if (api.connect.keydown(event)) {
            event.stopPropagation();
            return;
          }
          if (api.resize.keydown(event, key, "move")) {
            event.stopPropagation();
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            api.startConnection(key);
            return;
          }
          if (event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            api.selection.toggle(key, { reason: "node-press", event });
            return;
          }
          if (event.key === "Delete" || event.key === "Backspace") {
            event.preventDefault();
            event.stopPropagation();
            api.removeSelected();
            return;
          }
          if (event.key === "Escape") {
            event.stopPropagation();
            api.clearSelection();
          }
        },
        focusin: (_event, { el, api }) => {
          if (!el) return;
          api.viewport.reveal(api.viewport.rectOf(el), { padding: 48 });
        },
      },
    }),
    port: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (_state, { key }) => ({
        "aria-hidden": "true",
        "data-node": nodeOfPort(key),
        "data-side": sideOfPort(key),
        style: css({
          position: "absolute",
          top: "50%",
          "touch-action": "none",
        }),
      }),
      live: live((state, { api, key }) => ({
        "data-connect": api.connect.role(state, key),
      })),
      on: {
        pointerdown: (event, { el, api, key }) =>
          api.connect.pointerdown(event, key, el!),
      },
    }),
    handle: slot<{ id: string; box: string; handle: ResizeHandle }>({
      props: { id: "id", box: "string", handle: "string" },
      attrs: (state, { props, api }) => ({
        type: "button",
        "aria-label": `Resize ${state.meta[props.box]?.title ?? "node"} from the ${props.handle} corner`,
        tabindex: state.selected.includes(props.box) ? "0" : "-1",
        ...api.resize.handleAttrs(props.handle),
      }),
      on: {
        pointerdown: (event, { el, api, props }) =>
          api.resize.pointerdown(event, props.box, props.handle, el!),
        keydown: (event, { api, props }) => {
          if (api.resize.keydown(event, props.box, props.handle)) {
            event.stopPropagation();
          }
        },
      },
    }),
    lasso: slot({
      attrs: (state, { api }) => ({
        "aria-hidden": "true",
        style: `${css({
          position: "absolute",
          "pointer-events": "none",
          "border-radius": "2px",
          border: "1px solid rgba(129, 140, 248, 0.9)",
          background: "rgba(129, 140, 248, 0.12)",
        })};${api.lasso.style(state) ?? "display:none"}`,
      }),
    }),
    trigger: popupTrigger(
      slot as unknown as Parameters<typeof popupTrigger>[0],
    ),
    content: popupContent(
      slot as unknown as Parameters<typeof popupContent>[0],
    ),
    zoom: slot({
      attrs: () => ({ "aria-hidden": "true" }),
      live: live((_state, { api }) => ({
        "data-zoom": String(Math.round(api.viewport.get().zoom * 100)),
      })),
    }),
  }),
});

export const flow = flowPrimitive;
