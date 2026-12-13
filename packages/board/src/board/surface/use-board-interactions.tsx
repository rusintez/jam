import * as React from "react";
import type { BoardApi, BoardState } from "./board-types";

type IInteractionArgs = {
  api: BoardApi;
  state: BoardState;
};

const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  Boolean(target.closest("[contenteditable], input, textarea"));

const useClearClipboardOnBlur = (api: BoardApi) => {
  React.useEffect(() => {
    const onBlur = () => api.clearClipboard();
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [api]);
};

const usePasteShortcut = (api: BoardApi) => {
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "v"
      ) {
        return;
      }
      if (isEditableTarget(event.target)) return;
      if (!api.canPaste()) return;
      event.preventDefault();
      api.paste();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [api]);
};

const useFrameTouchGuards = () => {
  React.useEffect(() => {
    const frame = document.querySelector<HTMLElement>(".board-frame");
    if (!frame) return;
    let startX = 0;
    let startY = 0;
    let edge = false;
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        edge = false;
        return;
      }
      startX = event.touches[0]!.clientX;
      startY = event.touches[0]!.clientY;
      edge = startX <= 28 || startX >= window.innerWidth - 28;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (!edge || event.touches.length !== 1) return;
      const touch = event.touches[0]!;
      if (
        Math.abs(touch.clientX - startX) > Math.abs(touch.clientY - startY) &&
        event.cancelable
      ) {
        event.preventDefault();
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && event.cancelable) {
        event.preventDefault();
      }
    };
    frame.addEventListener("touchstart", onTouchStart, { passive: true });
    frame.addEventListener("touchmove", onTouchMove, { passive: false });
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      frame.removeEventListener("touchstart", onTouchStart);
      frame.removeEventListener("touchmove", onTouchMove);
      frame.removeEventListener("wheel", onWheel);
    };
  }, []);
};

const useConnectDropDismiss = (api: BoardApi, connectDrop: unknown) => {
  React.useEffect(() => {
    if (!connectDrop) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".board-connect-menu")) {
        return;
      }
      api.dismissConnectDrop();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") api.dismissConnectDrop();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [api, connectDrop]);
};

export function useBoardInteractions({ api, state }: IInteractionArgs) {
  useClearClipboardOnBlur(api);
  usePasteShortcut(api);
  useFrameTouchGuards();
  useConnectDropDismiss(api, state.connectDrop);
}
