import type { ResizeBox } from "@ui-sdk/core";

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

export const KIND_SUBTITLE: Record<NodeKind, string> = {
  trigger: "Webhook",
  tool: "HTTP request",
  agent: "Model call",
  human: "Approval",
  output: "Save result",
};

export const KIND_TITLE: Record<NodeKind, string> = {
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

export const leadsTo = (
  start: string,
  target: string,
  edges: Edge[],
): boolean => {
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

export const tidyAnchor = (
  id: string,
  parents: Record<string, string[]>,
  boxes: Record<string, ResizeBox>,
) => {
  const from = parents[id];
  if (!from.length) return boxes[id].y;
  const total = from.reduce((sum, parent) => sum + boxes[parent].y, 0);
  return total / from.length;
};
