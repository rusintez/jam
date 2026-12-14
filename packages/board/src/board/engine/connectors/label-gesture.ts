import type { Point } from "../../model";

export type ILabelGestureDeps = {
  getState: () => unknown;
  selectConnector: (id: string) => void;
  toCanvas: (clientX: number, clientY: number) => Point;
  labelPosition: (state: unknown, id: string, point: Point) => number | null;
  pushHistory: () => void;
  setLabelAt: (id: string, at: number) => void;
};

export const startConnectorLabelGesture = (
  id: string,
  event: PointerEvent,
  deps: ILabelGestureDeps,
) => {
  event.preventDefault();
  event.stopPropagation();
  deps.selectConnector(id);
  const startX = event.clientX;
  const startY = event.clientY;
  let pushed = false;
  const onMove = (moveEvent: PointerEvent) => {
    if (
      !pushed &&
      Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 2
    ) {
      return;
    }
    const point = deps.toCanvas(moveEvent.clientX, moveEvent.clientY);
    const at = deps.labelPosition(deps.getState(), id, point);
    if (at === null) return;
    if (!pushed) {
      deps.pushHistory();
      pushed = true;
    }
    deps.setLabelAt(id, at);
  };
  const finish = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
};
