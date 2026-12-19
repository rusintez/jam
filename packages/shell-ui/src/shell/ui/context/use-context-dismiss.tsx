import * as React from "react";

const POPUP_SELECTOR = [
  '[data-slot="dialog-content"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="select-content"]',
  '[data-slot="hover-card-content"]',
].join(", ");

const DISMISS_SELECTOR = [
  "#shell-context-panel",
  "[data-shell-context-toggle]",
  '[data-slot="dialog-overlay"]',
  POPUP_SELECTOR,
].join(", ");

export const useContextPanelDismiss = (onClose: () => void) => {
  React.useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest(DISMISS_SELECTOR)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector(POPUP_SELECTOR)) return;
      onClose();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);
};
