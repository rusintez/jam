import type { z } from "zod";
import {
  zConnectorAdd,
  zConnectorRow,
  zConnectorUpdate,
  zGroupAdd,
  zGroupRow,
} from "./schema";
import type { BoardSnapshot } from "./schema";
import { diffField } from "./object-rows";

const changedConnector = (
  old: BoardSnapshot["doc"]["connectors"][number],
  connector: BoardSnapshot["doc"]["connectors"][number],
) => {
  const changes: Record<string, unknown> = {};
  diffField(changes, "label", old.label, connector.label);
  diffField(changes, "join", old.join, connector.join);
  diffField(
    changes,
    "from",
    JSON.stringify(old.from),
    JSON.stringify(connector.from),
  );
  diffField(
    changes,
    "to",
    JSON.stringify(old.to),
    JSON.stringify(connector.to),
  );
  return Object.keys(changes).length
    ? (["~", connector.id, changes] as z.infer<typeof zConnectorUpdate>)
    : null;
};

const addConnector = (connector: BoardSnapshot["doc"]["connectors"][number]) =>
  [
    "+",
    connector.id,
    connector.from.objectId,
    connector.to.objectId,
    connector.label,
    connector.join,
  ] as z.infer<typeof zConnectorAdd>;

export const connectorRows = (
  previous: BoardSnapshot | null,
  current: BoardSnapshot,
  limit: number,
) => {
  if (!previous) {
    return current.doc.connectors.slice(0, limit).map(addConnector);
  }
  const before = new Map(
    previous.doc.connectors.map(connector => [connector.id, connector]),
  );
  const rows: z.infer<typeof zConnectorRow>[] = [];
  for (const connector of current.doc.connectors) {
    const old = before.get(connector.id);
    const row = old
      ? changedConnector(old, connector)
      : addConnector(connector);
    if (row) rows.push(row);
    before.delete(connector.id);
  }
  for (const id of before.keys()) rows.push(["-", id]);
  return rows;
};

const resetGroupRows = (current: BoardSnapshot, limit: number) =>
  (current.doc.groups ?? [])
    .slice(0, limit)
    .map(
      group => ["+", group.id, group.objectIds] as z.infer<typeof zGroupAdd>,
    );

export const groupRows = (
  previous: BoardSnapshot | null,
  current: BoardSnapshot,
  limit: number,
) => {
  if (!previous) return resetGroupRows(current, limit);
  const before = new Map(
    (previous.doc.groups ?? []).map(group => [group.id, group]),
  );
  const rows: z.infer<typeof zGroupRow>[] = [];
  for (const group of current.doc.groups ?? []) {
    const old = before.get(group.id);
    if (!old) {
      rows.push(["+", group.id, group.objectIds]);
    } else if (
      JSON.stringify(old.objectIds) !== JSON.stringify(group.objectIds)
    ) {
      rows.push(["~", group.id, { objectIds: group.objectIds }]);
    }
    before.delete(group.id);
  }
  for (const id of before.keys()) rows.push(["-", id]);
  return rows;
};
