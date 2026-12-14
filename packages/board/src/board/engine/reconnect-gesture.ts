import type { ConnectorSide, Point } from "../model";
import { snapAngle } from "./geometry";
import type { BoxOf, IConnectorState } from "./connector-geometry";
import type { ReconnectDraft } from "./types";

type IReconnectState = IConnectorState & {
  selectedConnector: string | null;
};

export type IReconnectGestureDeps = {
  getState: () => IReconnectState;
  boxOf: BoxOf;
  getRoute: (state: IConnectorState, id: string) => Point[];
  setReconnecting: (draft: ReconnectDraft | null) => void;
  setSelectedConnector: (id: string | null) => void;
  applyReconnect: (draft: ReconnectDraft) => void;
  pushHistory: () => void;
  toCanvas: (clientX: number, clientY: number) => Point;
  objectAtPoint: (clientX: number, clientY: number) => string | null;
  nearestSide: (
    state: IReconnectState,
    id: string,
    point: Point,
  ) => ConnectorSide | null;
  suppressNextClick: () => void;
  setStop: (cleanup: (() => void) | null) => void;
};

const hoverTarget = (
  event: PointerEvent,
  draft: ReconnectDraft,
  rawPoint: Point,
  endpoint: { objectId: string; side: ConnectorSide },
  deps: IReconnectGestureDeps,
) => {
  const hovered = deps.objectAtPoint(event.clientX, event.clientY);
  if (!hovered) return { targetId: null, targetSide: null };
  const side = deps.nearestSide(deps.getState(), hovered, rawPoint);
  if (!side) return { targetId: null, targetSide: null };
  if (hovered === endpoint.objectId && side === endpoint.side) {
    return { targetId: null, targetSide: null };
  }
  return { targetId: hovered, targetSide: side };
};

const noop = () => undefined;

const reconnectMove = (
  event: PointerEvent,
  route: Point[],
  connector: {
    from: { objectId: string; side: ConnectorSide };
    to: { objectId: string; side: ConnectorSide };
  },
  deps: IReconnectGestureDeps,
): ReconnectDraft | null => {
  const current = deps.getState();
  const draft = current.reconnecting;
  if (!draft) return null;
  const fixed = draft.end === "from" ? route[route.length - 1] : route[0];
  const rawPoint = deps.toCanvas(event.clientX, event.clientY);
  const point = event.shiftKey ? snapAngle(fixed, rawPoint) : rawPoint;
  const endpoint = draft.end === "from" ? connector.from : connector.to;
  const target = hoverTarget(event, draft, rawPoint, endpoint, deps);
  return { ...draft, x: point.x, y: point.y, ...target };
};

const finishReconnect = (
  draft: ReconnectDraft,
  deps: IReconnectGestureDeps,
) => {
  const current = deps.getState();
  if (
    draft.targetId &&
    draft.targetSide &&
    current.doc.connectors.some(item => item.id === draft.id)
  ) {
    deps.pushHistory();
    deps.applyReconnect(draft);
    deps.setSelectedConnector(draft.id);
  }
  deps.setReconnecting(null);
};

type IReconnectHandlers = {
  onMove: (event: PointerEvent) => void;
  finish: () => void;
  cancel: () => void;
};

const removeListeners = (
  handlers: IReconnectHandlers,
  deps: IReconnectGestureDeps,
) => {
  window.removeEventListener("pointermove", handlers.onMove);
  window.removeEventListener("pointerup", handlers.finish);
  window.removeEventListener("pointercancel", handlers.cancel);
  document.documentElement.style.userSelect = "";
  deps.setStop(null);
};

export const startReconnectGesture = (
  id: string,
  end: "from" | "to",
  event: PointerEvent,
  deps: IReconnectGestureDeps,
) => {
  const state = deps.getState();
  const connector = state.doc.connectors.find(item => item.id === id);
  if (!connector) return;
  const route = deps.getRoute(state, id);
  if (route.length < 2) return;
  const anchor = end === "from" ? route[0] : route[route.length - 1];
  event.preventDefault();
  event.stopPropagation();
  deps.setReconnecting({
    id,
    end,
    x: anchor.x,
    y: anchor.y,
    targetId: null,
    targetSide: null,
  });
  document.documentElement.style.userSelect = "none";
  let moved = false;
  const handlers: IReconnectHandlers = {
    onMove: noop,
    finish: noop,
    cancel: noop,
  };
  const cleanup = () => removeListeners(handlers, deps);
  handlers.onMove = moveEvent => {
    moved = true;
    const draft = reconnectMove(moveEvent, route, connector, deps);
    if (draft) deps.setReconnecting(draft);
  };
  handlers.finish = () => {
    cleanup();
    const draft = deps.getState().reconnecting;
    if (draft) finishReconnect(draft, deps);
    if (moved) deps.suppressNextClick();
  };
  handlers.cancel = () => {
    cleanup();
    if (deps.getState().reconnecting) deps.setReconnecting(null);
  };
  deps.setStop(cleanup);
  window.addEventListener("pointermove", handlers.onMove);
  window.addEventListener("pointerup", handlers.finish);
  window.addEventListener("pointercancel", handlers.cancel);
};
