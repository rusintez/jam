import { type Connector, type ConnectorSide, type Point } from "../model";
import { sidePoint, snapAngle } from "./geometry";
import type { BoxOf, IConnectorState } from "./connector-geometry";
import type { ConnectDraft, ConnectDrop } from "./types";

type IConnectState = IConnectorState & {
  selected: string[];
  connectDrop: ConnectDrop | null;
};

export type IConnectGestureDeps = {
  getState: () => IConnectState;
  boxOf: BoxOf;
  setConnecting: (draft: ConnectDraft | null) => void;
  setConnectDrop: (drop: ConnectDrop | null) => void;
  setSelected: (ids: string[]) => void;
  setSelectedConnector: (id: string | null) => void;
  addConnector: (connector: Connector) => void;
  pushHistory: () => void;
  toCanvas: (clientX: number, clientY: number) => Point;
  objectAtPoint: (clientX: number, clientY: number) => string | null;
  nearestSide: (
    state: IConnectState,
    id: string,
    point: Point,
  ) => ConnectorSide | null;
  nextConnectorId: () => string;
  setStop: (cleanup: (() => void) | null) => void;
};

type IGesture = {
  deps: IConnectGestureDeps;
  anchor: Point;
  cleanup: () => void;
  onMove: (event: PointerEvent) => void;
  finish: () => void;
  cancel: () => void;
};

const hoverTarget = (
  event: PointerEvent,
  draft: ConnectDraft,
  rawPoint: Point,
  deps: IConnectGestureDeps,
) => {
  const hovered = deps.objectAtPoint(event.clientX, event.clientY);
  if (!hovered) return { targetId: null, targetSide: null };
  const side = deps.nearestSide(deps.getState(), hovered, rawPoint);
  if (!side || (hovered === draft.fromId && side === draft.fromSide)) {
    return { targetId: null, targetSide: null };
  }
  return { targetId: hovered, targetSide: side };
};

const moveDraft = (event: PointerEvent, anchor: Point, gesture: IGesture) => {
  const deps = gesture.deps;
  const draft = deps.getState().connecting;
  if (!draft) return;
  const rawPoint = deps.toCanvas(event.clientX, event.clientY);
  const point = event.shiftKey ? snapAngle(anchor, rawPoint) : rawPoint;
  const target = hoverTarget(event, draft, rawPoint, deps);
  deps.setConnecting({ ...draft, ...point, ...target });
};

const finishConnect = (gesture: IGesture) => {
  const deps = gesture.deps;
  gesture.cleanup();
  const draft = deps.getState().connecting;
  if (!draft) return;
  if (draft.targetId && draft.targetSide) {
    deps.pushHistory();
    const id = deps.nextConnectorId();
    deps.addConnector({
      id,
      from: { objectId: draft.fromId, side: draft.fromSide },
      to: { objectId: draft.targetId, side: draft.targetSide },
      end: "arrow",
    });
    deps.setSelected([]);
    deps.setSelectedConnector(id);
  } else {
    deps.setConnectDrop({
      fromId: draft.fromId,
      fromSide: draft.fromSide,
      x: draft.x,
      y: draft.y,
    });
  }
  deps.setConnecting(null);
};

export const startConnectGesture = (
  side: ConnectorSide,
  event: PointerEvent,
  deps: IConnectGestureDeps,
) => {
  const state = deps.getState();
  if (state.selected.length !== 1) return;
  const fromId = state.selected[0];
  const fromBox = deps.boxOf(state, fromId);
  if (!fromBox) return;
  event.preventDefault();
  event.stopPropagation();
  const anchor = sidePoint(fromBox, side);
  deps.setConnectDrop(null);
  deps.setSelectedConnector(null);
  deps.setConnecting({
    fromId,
    fromSide: side,
    x: anchor.x,
    y: anchor.y,
    targetId: null,
    targetSide: null,
  });
  document.documentElement.style.userSelect = "none";
  const gesture = {
    deps,
    anchor,
    cleanup: () => undefined,
    onMove: (_moveEvent: PointerEvent) => undefined,
    finish: () => undefined,
    cancel: () => undefined,
  } as IGesture;
  gesture.cleanup = () => {
    window.removeEventListener("pointermove", gesture.onMove);
    window.removeEventListener("pointerup", gesture.finish);
    window.removeEventListener("pointercancel", gesture.cancel);
    document.documentElement.style.userSelect = "";
    deps.setStop(null);
  };
  gesture.onMove = moveEvent => moveDraft(moveEvent, anchor, gesture);
  gesture.finish = () => finishConnect(gesture);
  gesture.cancel = () => {
    gesture.cleanup();
    if (deps.getState().connecting) deps.setConnecting(null);
  };
  deps.setStop(gesture.cleanup);
  window.addEventListener("pointermove", gesture.onMove);
  window.addEventListener("pointerup", gesture.finish);
  window.addEventListener("pointercancel", gesture.cancel);
};
