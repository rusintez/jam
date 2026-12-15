import type { BoardDoc } from "../model";

const nextFor = (ids: string[], pattern: RegExp) => {
  let next = 1;
  for (const id of ids) {
    const match = pattern.exec(id);
    if (match) next = Math.max(next, Number(match[1]) + 1);
  }
  return next;
};

export const createBoardIds = (doc: BoardDoc) => {
  let nextObject = nextFor(Object.keys(doc.objects), /^o-(\d+)$/);
  let nextConnector = nextFor(
    doc.connectors.map(connector => connector.id),
    /^c-(\d+)$/,
  );
  let nextGroup = nextFor(
    (doc.groups ?? []).map(group => group.id),
    /^g-(\d+)$/,
  );

  const refresh = (nextDoc: BoardDoc) => {
    nextObject = Math.max(
      nextObject,
      nextFor(Object.keys(nextDoc.objects), /^o-(\d+)$/),
    );
    nextConnector = Math.max(
      nextConnector,
      nextFor(
        nextDoc.connectors.map(connector => connector.id),
        /^c-(\d+)$/,
      ),
    );
    nextGroup = Math.max(
      nextGroup,
      nextFor(
        (nextDoc.groups ?? []).map(group => group.id),
        /^g-(\d+)$/,
      ),
    );
  };

  return {
    refresh,
    objectId: () => `o-${nextObject++}`,
    connectorId: () => `c-${nextConnector++}`,
    groupId: () => `g-${nextGroup++}`,
    connectorStart: () => nextConnector,
  };
};
