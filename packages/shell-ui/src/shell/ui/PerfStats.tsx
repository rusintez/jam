import * as React from "react";
import Stats from "stats.js";

export function PerfStats() {
  React.useEffect(() => {
    if (import.meta.env.MODE === "test") return;
    const stats = new Stats();
    stats.showPanel(0);
    stats.dom.style.top = "58px";
    stats.dom.style.left = "auto";
    stats.dom.style.right = "10px";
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
  }, []);
  return null;
}
