import { objectAtPoint } from "../dom";
import { startConnectGesture } from "./gesture";
import { nearestSideFor } from "./geometry";
import { planConnectTarget } from "./target";
import type { ConnectorSide } from "../../model";
import type { IConnectorHost } from "./interaction-deps";

type IStopRef = { current: (() => void) | null };

const startConnect = (host: IConnectorHost, stop: IStopRef) => {
  return (side: ConnectorSide, event: PointerEvent) =>
    startConnectGesture(side, event, {
      getState: host.getState,
      boxOf: host.boxOf,
      setConnecting: draft => host.setValue("connecting", draft, "connect"),
      setConnectDrop: drop => host.setValue("connectDrop", drop, "connect"),
      setSelected: ids => host.setValue("selected", ids, "connect"),
      setSelectedConnector: id =>
        host.setValue("selectedConnector", id, "connect"),
      addConnector: connector => {
        const current = host.getState();
        host.setValue(
          "doc",
          {
            ...current.doc,
            connectors: [...current.doc.connectors, connector],
          },
          "connect",
        );
      },
      pushHistory: host.pushHistory,
      toCanvas: host.toCanvas,
      objectAtPoint,
      nearestSide: (state, id, point) =>
        nearestSideFor(state, id, point, host.boxOf),
      nextConnectorId: () => host.ids.connectorId(),
      setStop: cleanup => {
        stop.current = cleanup;
      },
    });
};

const cancelConnect = (host: IConnectorHost, stop: IStopRef) => () => {
  stop.current?.();
  stop.current = null;
  if (host.getState().connecting) {
    host.setValue("connecting", null, "connect");
  }
  if (host.getState().connectDrop) {
    host.setValue("connectDrop", null, "connect");
  }
};

const dismissConnectDrop = (host: IConnectorHost) => () => {
  if (host.getState().connectDrop) {
    host.setValue("connectDrop", null, "connect");
  }
};

const addConnectTarget = (host: IConnectorHost) => {
  return (choice: "sticker" | "shape" | "clone") => {
    const current = host.getState();
    const drop = current.connectDrop;
    if (!drop) return;
    const result = planConnectTarget({
      state: current,
      drop,
      choice,
      nextObjectId: host.ids.objectId,
      nextConnectorId: () => host.ids.connectorId(),
      boxOf: host.boxOf,
    });
    if (!result) return;
    host.pushHistory();
    host.setValue("doc", result.doc, "connect");
    host.setValue("positions", result.positions, "connect");
    host.setValue("selected", [result.id], "connect");
    host.setValue("selectedConnector", null, "connect");
    host.setValue("connectDrop", null, "connect");
    host.setValue("editing", null, "connect");
    host.setValue("tool", "select", "connect");
  };
};

export const createConnectActions = (host: IConnectorHost) => {
  const stop: IStopRef = { current: null };
  return {
    startConnect: startConnect(host, stop),
    cancelConnect: cancelConnect(host, stop),
    dismissConnectDrop: dismissConnectDrop(host),
    addConnectTarget: addConnectTarget(host),
  };
};
