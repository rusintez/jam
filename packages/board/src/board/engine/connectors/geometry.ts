import type { MoveDraft } from "@ui-sdk/core";
import {
  connectorStyle,
  type BoardDoc,
  type Connector,
  type ConnectorSide,
  type ConnectorStyle,
  type Point,
} from "../../model";
import {
  SIDES,
  curveControls,
  curveSamples,
  polylineMidpoint,
  roundedPath,
  sideNormal,
  sidePoint,
  trimTo,
} from "../geometry";
import { curvePath, customElbowRoute } from "../routes";
import type { Box, ConnectDraft, ReconnectDraft } from "../types";

export type IConnectorState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
  moving: MoveDraft | null;
  settling: MoveDraft | null;
  connecting: ConnectDraft | null;
  reconnecting: ReconnectDraft | null;
};

export type BoxOf = (state: IConnectorState, id: string) => Box | null;

const ARROW_INSET = 10;

const draftPoint = (
  draft: ConnectDraft | ReconnectDraft,
  target: Box | null,
): Point =>
  target && draft.targetSide
    ? sidePoint(target, draft.targetSide)
    : { x: draft.x, y: draft.y };

const draftNormal = (
  draft: ConnectDraft | ReconnectDraft,
  target: Box | null,
  fallback: ConnectorSide,
) => sideNormal(target && draft.targetSide ? draft.targetSide : fallback);

const connectorPoints = (
  state: IConnectorState,
  connector: Connector,
  boxOf: BoxOf,
) => {
  const from = boxOf(state, connector.from.objectId);
  const to = boxOf(state, connector.to.objectId);
  if (!from || !to) return null;
  const draft =
    state.reconnecting?.id === connector.id ? state.reconnecting : null;
  if (!draft) {
    return {
      a: sidePoint(from, connector.from.side),
      b: sidePoint(to, connector.to.side),
      fromNormal: sideNormal(connector.from.side),
      toNormal: sideNormal(connector.to.side),
    };
  }
  const target = draft.targetId ? boxOf(state, draft.targetId) : null;
  if (draft.end === "from") {
    return {
      a: draftPoint(draft, target),
      b: sidePoint(to, connector.to.side),
      fromNormal: draftNormal(draft, target, connector.from.side),
      toNormal: sideNormal(connector.to.side),
    };
  }
  return {
    a: sidePoint(from, connector.from.side),
    b: draftPoint(draft, target),
    fromNormal: sideNormal(connector.from.side),
    toNormal: draftNormal(draft, target, connector.to.side),
  };
};

const straightGeometry = (a: Point, b: Point, style: ConnectorStyle) => {
  const lineA = style.start === "arrow" ? trimTo(a, b, ARROW_INSET) : a;
  const lineB = style.end === "arrow" ? trimTo(b, a, ARROW_INSET) : b;
  return {
    path: `M ${a.x} ${a.y} L ${b.x} ${b.y}`,
    linePath: `M ${lineA.x} ${lineA.y} L ${lineB.x} ${lineB.y}`,
    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    points: [a, b],
    samples: [a, b],
  };
};

const elbowGeometry = (
  connector: Connector,
  a: Point,
  b: Point,
  fromNormal: Point,
  toNormal: Point,
  style: ConnectorStyle,
) => {
  const routePoints = customElbowRoute(
    a,
    b,
    fromNormal,
    toNormal,
    connector.waypoints,
  );
  const linePoints = routePoints.map(point => ({ ...point }));
  if (style.start === "arrow") {
    linePoints[0] = trimTo(linePoints[0], linePoints[1], ARROW_INSET);
  }
  if (style.end === "arrow") {
    const last = linePoints.length - 1;
    linePoints[last] = trimTo(
      linePoints[last],
      linePoints[last - 1],
      ARROW_INSET,
    );
  }
  return {
    path: roundedPath(routePoints),
    linePath: roundedPath(linePoints),
    mid: polylineMidpoint(routePoints),
    points: routePoints,
    samples: routePoints,
  };
};

const curveGeometry = (
  a: Point,
  b: Point,
  fromNormal: Point,
  toNormal: Point,
  style: ConnectorStyle,
) => {
  const { c1, c2 } = curveControls(a, b, fromNormal, toNormal);
  const lineA = style.start === "arrow" ? trimTo(a, c1, ARROW_INSET) : a;
  const lineB = style.end === "arrow" ? trimTo(b, c2, ARROW_INSET) : b;
  return {
    path: `M ${a.x} ${a.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`,
    linePath: `M ${lineA.x} ${lineA.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${lineB.x} ${lineB.y}`,
    mid: {
      x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8,
      y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8,
    },
    points: [a, b],
    samples: curveSamples(a, c1, c2, b),
  };
};

export const computeConnectorGeometry = (
  state: IConnectorState,
  id: string,
  boxOf: BoxOf,
) => {
  const connector = state.doc.connectors.find(item => item.id === id);
  if (!connector) return null;
  const points = connectorPoints(state, connector, boxOf);
  if (!points) return null;
  const { a, b, fromNormal, toNormal } = points;
  const style = connectorStyle(connector);
  if (style.join === "straight") return straightGeometry(a, b, style);
  if (style.join === "elbow") {
    return elbowGeometry(connector, a, b, fromNormal, toNormal, style);
  }
  return curveGeometry(a, b, fromNormal, toNormal, style);
};

export const draftPathFor = (state: IConnectorState, boxOf: BoxOf) => {
  const draft = state.connecting;
  if (!draft) return "";
  const from = boxOf(state, draft.fromId);
  if (!from) return "";
  const target = draft.targetId ? boxOf(state, draft.targetId) : null;
  const a = sidePoint(from, draft.fromSide);
  const b = draftPoint(draft, target);
  const toNormal =
    target && draft.targetSide ? sideNormal(draft.targetSide) : null;
  return curvePath(a, b, sideNormal(draft.fromSide), toNormal);
};

export const nearestSideFor = (
  state: IConnectorState,
  id: string,
  point: Point,
  boxOf: BoxOf,
): ConnectorSide | null => {
  const box = boxOf(state, id);
  if (!box) return null;
  let best: ConnectorSide | null = null;
  let distance = Infinity;
  for (const side of SIDES) {
    const anchor = sidePoint(box, side);
    const next = Math.hypot(anchor.x - point.x, anchor.y - point.y);
    if (next < distance) {
      distance = next;
      best = side;
    }
  }
  return best;
};
