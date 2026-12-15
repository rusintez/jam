import * as React from "react";
import type { ToolbarMenu } from "../toolbar-menu";
import type { SetToolbarMenu } from "./selection-types";

const closeOnBlur = (close: () => void) => {
  const onPointerDown = (event: PointerEvent) => {
    const target = event.target;
    if (target instanceof Element && target.closest(".board-sel-toolbar"))
      return;
    close();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") close();
  };
  window.addEventListener("blur", close);
  window.addEventListener("keydown", onKeyDown);
  document.addEventListener("pointerdown", onPointerDown, true);
  return () => {
    window.removeEventListener("blur", close);
    window.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("pointerdown", onPointerDown, true);
  };
};

export const useToolbarMenuDismiss = (
  activeMenu: ToolbarMenu,
  setActiveMenu: SetToolbarMenu,
) => {
  React.useEffect(() => {
    if (!activeMenu) return;
    return closeOnBlur(() => setActiveMenu(null));
  }, [activeMenu, setActiveMenu]);
};
