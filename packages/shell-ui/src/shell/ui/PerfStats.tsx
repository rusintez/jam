import * as React from "react";
import Stats from "stats.js";
import { readPerfStatsVisible, writePerfStatsVisible } from "../engine/perf";
import { onPerfStatsToggle } from "./ui-events";

const readStoredVisibility = () => {
  try {
    return readPerfStatsVisible(globalThis.localStorage);
  } catch {
    return false;
  }
};

export function PerfStats() {
  const [visible, setVisible] = React.useState(readStoredVisibility);
  React.useEffect(() => {
    try {
      writePerfStatsVisible(globalThis.localStorage, visible);
    } catch {
      // Storage can be unavailable in private or embedded contexts.
    }
  }, [visible]);
  React.useEffect(
    () => onPerfStatsToggle(() => setVisible(current => !current)),
    [],
  );
  React.useEffect(() => {
    if (!visible || import.meta.env.MODE === "test") return;
    const stats = new Stats();
    stats.showPanel(0);
    stats.dom.style.top = "calc(env(safe-area-inset-top, 0px) + 84px)";
    stats.dom.style.left = "auto";
    stats.dom.style.right = "12px";
    stats.dom.style.borderRadius = "4px";
    stats.dom.style.overflow = "hidden";
    document.body.appendChild(stats.dom);
    let frame = 0;
    const loop = () => {
      stats.update();
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      stats.dom.remove();
    };
  }, [visible]);
  return null;
}
