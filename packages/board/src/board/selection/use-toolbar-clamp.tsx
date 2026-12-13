import * as React from "react";
import { clampToolbarToViewport } from "./menu-clamp";

export const useToolbarClamp = (
  toolbarRef: React.RefObject<HTMLDivElement | null>,
  zoom: number,
) => {
  React.useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const clamp = () => clampToolbarToViewport(toolbar, zoom);
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  });
};
