import * as React from "react";
import { viewportMetrics } from "./viewport-metrics";

export function useVisualViewport() {
  React.useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const update = () => {
      const metrics = viewportMetrics(
        window.innerHeight,
        viewport
          ? { height: viewport.height, offsetTop: viewport.offsetTop }
          : null,
      );
      root.style.setProperty("--board-vv-height", `${metrics.height}px`);
      root.style.setProperty("--board-vv-bottom", `${metrics.bottom}px`);
    };
    update();
    window.addEventListener("resize", update);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      root.style.removeProperty("--board-vv-height");
      root.style.removeProperty("--board-vv-bottom");
    };
  }, []);
}

export function useViewportWidth() {
  const [width, setWidth] = React.useState(() => window.innerWidth);
  React.useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  return width;
}
