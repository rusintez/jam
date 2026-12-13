import * as React from "react";
import type { IBoardCursor, IBoardPresenceUser } from "../app-types";
import type { BoardApi, BoardState } from "./board-types";

export type IRemoteEdit = {
  cursor: IBoardCursor;
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

type IDerivedArgs = {
  state: BoardState;
  api: BoardApi;
  presence: IBoardPresenceUser[];
  cursors: Record<string, IBoardCursor>;
};

const useVisibleCursors = (
  presence: IBoardPresenceUser[],
  cursors: Record<string, IBoardCursor>,
) =>
  Object.values(cursors).filter(cursor =>
    presence.some(person => person.clientId === cursor.clientId),
  );

const useRemoteEdits = (state: BoardState, cursors: IBoardCursor[]) => {
  const remoteEdits: IRemoteEdit[] = [];
  for (const cursor of cursors) {
    const id = cursor.editing;
    if (!id || remoteEdits.some(edit => edit.id === id)) continue;
    const position = state.positions[id];
    const size = state.doc.sizes[id];
    if (!position || !size || !state.doc.objects[id]) continue;
    remoteEdits.push({
      cursor,
      id,
      x: position.x,
      y: position.y,
      width: size.width,
      height: size.height,
    });
  }
  return remoteEdits;
};

const useRenderedOrder = (state: BoardState, api: BoardApi) =>
  React.useMemo(() => {
    if (state.doc.order.length <= 80) return state.doc.order;
    const view = api.viewport.visible();
    const scale = state.viewport.zoom || 1;
    const rawWidth = view.right - view.left;
    const rawHeight = view.bottom - view.top;
    const width = rawWidth > 0 ? rawWidth : window.innerWidth / scale;
    const height = rawHeight > 0 ? rawHeight : window.innerHeight / scale;
    const left = rawWidth > 0 ? view.left : -state.viewport.x / scale;
    const top = rawHeight > 0 ? view.top : -state.viewport.y / scale;
    const padX = Math.max(600 / scale, width);
    const padY = Math.max(600 / scale, height);
    const selected = new Set(state.selected);
    return state.doc.order.filter(id => {
      if (selected.has(id) || state.editing === id) return true;
      const position = state.positions[id];
      const size = state.doc.sizes[id];
      if (!position || !size) return true;
      return (
        position.x + size.width >= left - padX &&
        position.x <= left + width + padX &&
        position.y + size.height >= top - padY &&
        position.y <= top + height + padY
      );
    });
  }, [
    api,
    state.doc.order,
    state.doc.sizes,
    state.editing,
    state.positions,
    state.selected,
    state.viewport,
  ]);

const buildAgentContext = (state: BoardState) =>
  JSON.stringify({
    title: state.doc.title,
    viewport: state.viewport,
    selected: state.selected,
    groups: state.doc.groups ?? [],
    connectors: state.doc.connectors.slice(0, 120).map(connector => ({
      id: connector.id,
      from: connector.from,
      to: connector.to,
      label: connector.label,
    })),
    objects: state.doc.order.slice(0, 80).map(id => {
      const object = state.doc.objects[id];
      const position = state.positions[id];
      const size = state.doc.sizes[id];
      return object && position && size
        ? {
            id,
            kind: object.kind,
            text: object.text.slice(0, 300),
            color: object.color,
            textColor: object.textColor,
            align: object.align,
            fontSize: object.fontSize,
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
          }
        : null;
    }),
  });

export function useBoardDerived({
  state,
  api,
  presence,
  cursors,
}: IDerivedArgs) {
  const zoom = state.viewport.zoom || 1;
  const visibleCursors = useVisibleCursors(presence, cursors);
  const remoteEdits = useRemoteEdits(state, visibleCursors);
  const renderedOrder = useRenderedOrder(state, api);
  const agentContext = buildAgentContext(state);
  const hasObjects = state.doc.order.length > 0;
  return {
    zoom,
    visibleCursors,
    remoteEdits,
    renderedOrder,
    agentContext,
    hasObjects,
  };
}
