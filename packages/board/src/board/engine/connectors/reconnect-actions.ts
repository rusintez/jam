import { objectAtPoint, suppressNextClick } from "../dom";
import { computeConnectorGeometry, nearestSideFor } from "./geometry";
import { startReconnectGesture, type IReconnectGestureDeps } from "./reconnect";
import type { IConnectorState } from "./geometry";
import type { Point } from "../../model";
import type { IConnectorHost } from "./interaction-deps";

type IStopRef = { current: (() => void) | null };

const computeRoute = (
  host: IConnectorHost,
  state: IConnectorState,
  id: string,
): Point[] => computeConnectorGeometry(state, id, host.boxOf)?.points ?? [];

const applyReconnect = (host: IConnectorHost) => {
  return (draft: Parameters<IReconnectGestureDeps["applyReconnect"]>[0]) => {
    const current = host.getState();
    host.setValue(
      "doc",
      {
        ...current.doc,
        connectors: current.doc.connectors.map(item =>
          item.id === draft.id
            ? {
                ...item,
                from:
                  draft.end === "from"
                    ? {
                        objectId: draft.targetId!,
                        side: draft.targetSide!,
                      }
                    : item.from,
                to:
                  draft.end === "to"
                    ? {
                        objectId: draft.targetId!,
                        side: draft.targetSide!,
                      }
                    : item.to,
                waypoints: undefined,
              }
            : item,
        ),
      },
      "reconnect",
    );
  };
};

const buildDeps = (
  host: IConnectorHost,
  stop: IStopRef,
): IReconnectGestureDeps => ({
  getState: host.getState,
  boxOf: host.boxOf,
  getRoute: (state, routeId) => computeRoute(host, state, routeId),
  setReconnecting: draft => host.setValue("reconnecting", draft, "reconnect"),
  setSelectedConnector: connectorId =>
    host.setValue("selectedConnector", connectorId, "reconnect"),
  applyReconnect: applyReconnect(host),
  pushHistory: host.pushHistory,
  toCanvas: host.toCanvas,
  objectAtPoint,
  nearestSide: (state, connectorId, point) =>
    nearestSideFor(state, connectorId, point, host.boxOf),
  suppressNextClick,
  setStop: cleanup => {
    stop.current = cleanup;
  },
});

const cancelReconnect = (host: IConnectorHost, stop: IStopRef) => () => {
  stop.current?.();
  stop.current = null;
  if (host.getState().reconnecting) {
    host.setValue("reconnecting", null, "reconnect");
  }
};

export const createReconnectActions = (host: IConnectorHost) => {
  const stop: IStopRef = { current: null };
  return {
    startReconnect: (id: string, end: "from" | "to", event: PointerEvent) =>
      startReconnectGesture(id, end, event, buildDeps(host, stop)),
    cancelReconnect: cancelReconnect(host, stop),
  };
};
