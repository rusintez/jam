import {
  connectorDeletedDoc,
  connectorLabelAtDoc,
  connectorLabelDoc,
  connectorStyleDoc,
} from "./ops";
import { connectorLabelPositionFor } from "./label";
import type { IConnectorState } from "./geometry";
import { startConnectorLabelGesture } from "./label-gesture";
import type { ConnectorStyle, IConnectorHost } from "./interaction-deps";

const selectConnector = (host: IConnectorHost) => (id: string | null) => {
  host.setValue("selected", [], "connector-press");
  host.setValue("editing", null, "connector-press");
  host.setValue("selectedConnector", id, "connector-press");
};

const setConnectorStyle = (host: IConnectorHost) => {
  return (id: string, patch: Partial<ConnectorStyle>) => {
    const doc = connectorStyleDoc(host.getState(), id, patch);
    if (!doc) return;
    host.pushHistory();
    host.setValue("doc", doc, "connector-style");
  };
};

const setConnectorLabel = (host: IConnectorHost) => {
  return (id: string, label: string) => {
    const doc = connectorLabelDoc(host.getState(), id, label);
    if (!doc) return;
    host.pushHistory();
    host.setValue("doc", doc, "connector-label");
  };
};

const deleteConnector = (host: IConnectorHost) => {
  return (id: string) => {
    const current = host.getState();
    const doc = connectorDeletedDoc(current.doc, id);
    if (!doc) return;
    host.pushHistory();
    host.setValue("doc", doc, "delete-connector");
    if (current.selectedConnector === id) {
      host.setValue("selectedConnector", null, "delete-connector");
    }
  };
};

const dragConnectorLabel = (host: IConnectorHost) => {
  const select = selectConnector(host);
  return (id: string, event: PointerEvent) =>
    startConnectorLabelGesture(id, event, {
      getState: host.getState,
      selectConnector: select,
      toCanvas: host.toCanvas,
      labelPosition: (state, connectorId, point) =>
        connectorLabelPositionFor(
          state as IConnectorState,
          connectorId,
          point,
          host.boxOf,
        ),
      pushHistory: host.pushHistory,
      setLabelAt: (connectorId, at) => {
        host.setValue(
          "doc",
          connectorLabelAtDoc(host.getState().doc, connectorId, at),
          "connector-label-position",
        );
      },
    });
};

export const createConnectorActions = (host: IConnectorHost) => ({
  selectConnector: selectConnector(host),
  setConnectorStyle: setConnectorStyle(host),
  setConnectorLabel: setConnectorLabel(host),
  deleteConnector: deleteConnector(host),
  dragConnectorLabel: dragConnectorLabel(host),
});
