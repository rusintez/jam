import type { ITouchState } from "./touch-state";

export const DOUBLE_TAP_MS = 500;

export const registerTouchTap = (
  touch: ITouchState,
  key: string,
  pointerType: string,
  time = Date.now(),
) => {
  if (pointerType === "mouse") return false;
  if (touch.lastTap?.id === key && time - touch.lastTap.time < DOUBLE_TAP_MS) {
    touch.lastTap = null;
    return true;
  }
  touch.lastTap = { id: key, time };
  return false;
};
