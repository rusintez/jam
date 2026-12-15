import * as React from "react";
import { clampPopoverToViewport } from "./menu-clamp";

export const useMenuClamp = (ref: React.RefObject<HTMLDivElement | null>) => {
  React.useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const clamp = () => clampPopoverToViewport(menu);
    clamp();
    window.addEventListener("resize", clamp);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", clamp);
    viewport?.addEventListener("scroll", clamp);
    return () => {
      window.removeEventListener("resize", clamp);
      viewport?.removeEventListener("resize", clamp);
      viewport?.removeEventListener("scroll", clamp);
    };
  }, [ref]);
};
