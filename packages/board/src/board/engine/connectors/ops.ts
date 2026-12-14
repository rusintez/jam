import {
  connectorStyle,
  type BoardDoc,
  type ConnectorStyle,
} from "../../model";

type IConnectorState = { doc: BoardDoc };

const connectorFor = (doc: BoardDoc, id: string) =>
  doc.connectors.find(item => item.id === id);

export const connectorStyleDoc = (
  state: IConnectorState,
  id: string,
  patch: Partial<ConnectorStyle>,
) => {
  const connector = connectorFor(state.doc, id);
  if (!connector) return null;
  const current = connectorStyle(connector);
  const changed = (Object.keys(patch) as (keyof ConnectorStyle)[]).some(
    key => current[key] !== patch[key],
  );
  if (!changed) return null;
  return {
    ...state.doc,
    connectors: state.doc.connectors.map(item =>
      item.id === id ? { ...item, ...patch } : item,
    ),
  };
};

export const connectorLabelDoc = (
  state: IConnectorState,
  id: string,
  label: string,
) => {
  const connector = connectorFor(state.doc, id);
  if (!connector) return null;
  const next = label.trim();
  if ((connector.label ?? "") === next) return null;
  return {
    ...state.doc,
    connectors: state.doc.connectors.map(item =>
      item.id === id ? { ...item, label: next || undefined } : item,
    ),
  };
};

export const connectorDeletedDoc = (doc: BoardDoc, id: string) => {
  if (!connectorFor(doc, id)) return null;
  return {
    ...doc,
    connectors: doc.connectors.filter(connector => connector.id !== id),
  };
};

export const connectorLabelAtDoc = (
  doc: BoardDoc,
  id: string,
  at: number,
): BoardDoc => ({
  ...doc,
  connectors: doc.connectors.map(item =>
    item.id === id ? { ...item, labelAt: at } : item,
  ),
});
