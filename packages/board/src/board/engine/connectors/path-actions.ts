import { sideNormal } from "../geometry";
import { computeConnectorGeometry } from "./geometry";
import { jointRemovalRoute, segmentRemovalRoute } from "./path-edit";
import { startPathJointGesture, startPathSegmentGesture } from "./path-gesture";
import type { IConnectorState } from "./geometry";
import type { Point } from "../../model";
import type { IConnectorHost } from "./interaction-deps";

const applyWaypoints = (host: IConnectorHost) => {
  return (id: string, points: Point[]) => {
    const current = host.getState();
    const connector = current.doc.connectors.find(item => item.id === id);
    if (!connector) return;
    host.setValue(
      "doc",
      {
        ...current.doc,
        connectors: current.doc.connectors.map(item =>
          item.id === id ? { ...item, waypoints: points.slice(1, -1) } : item,
        ),
      },
      "path",
    );
  };
};

const routeFor = (host: IConnectorHost, state: IConnectorState, id: string) =>
  computeConnectorGeometry(state, id, host.boxOf)?.points ?? [];

const pathDeps = (
  host: IConnectorHost,
  apply: (id: string, points: Point[]) => void,
) => ({
  getState: host.getState,
  getRoute: (state: IConnectorState, id: string) => routeFor(host, state, id),
  setPathSnap: (pathSnap: { axis: "x" | "y"; value: number } | null) =>
    host.setValue("pathSnap", pathSnap, "path-snap"),
  applyWaypoints: apply,
  pushHistory: host.pushHistory,
  toCanvas: host.toCanvas,
  suppressNextClick: () => undefined,
  setStop: () => undefined,
});

const startPathSegment = (host: IConnectorHost) => {
  const apply = applyWaypoints(host);
  const deps = pathDeps(host, apply);
  return (id: string, index: number, event: PointerEvent) =>
    startPathSegmentGesture(id, index, event, deps);
};

const startPathJoint = (host: IConnectorHost) => {
  const apply = applyWaypoints(host);
  const deps = pathDeps(host, apply);
  return (id: string, index: number, event: PointerEvent) =>
    startPathJointGesture(id, index, event, deps);
};

const removePathJoint = (host: IConnectorHost) => {
  const apply = applyWaypoints(host);
  return (id: string, index: number) => {
    const current = host.getState();
    const connector = current.doc.connectors.find(item => item.id === id);
    if (!connector) return;
    const normalized = jointRemovalRoute(
      routeFor(host, current, id),
      index,
      sideNormal(connector.from.side),
      sideNormal(connector.to.side),
    );
    if (!normalized) return;
    host.pushHistory();
    apply(id, normalized);
  };
};

const removePathSegment = (host: IConnectorHost) => {
  const apply = applyWaypoints(host);
  return (id: string, index: number) => {
    const current = host.getState();
    const connector = current.doc.connectors.find(item => item.id === id);
    if (!connector) return;
    const route = segmentRemovalRoute(
      routeFor(host, current, id),
      index,
      sideNormal(connector.from.side),
      sideNormal(connector.to.side),
    );
    if (!route) return;
    host.pushHistory();
    apply(id, route);
  };
};

export const createPathActions = (host: IConnectorHost) => ({
  startPathSegment: startPathSegment(host),
  startPathJoint: startPathJoint(host),
  removePathJoint: removePathJoint(host),
  removePathSegment: removePathSegment(host),
});
