import * as React from "react";

export const toggleFullscreenMode = () => {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
    return;
  }
  void document.documentElement.requestFullscreen().catch(() => undefined);
};

export const useFullscreen = () => {
  const [fullscreen, setFullscreen] = React.useState(
    () => typeof document !== "undefined" && !!document.fullscreenElement,
  );
  const [canFullscreen] = React.useState(
    () => typeof document !== "undefined" && document.fullscreenEnabled,
  );
  React.useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  return { fullscreen, canFullscreen };
};

export const useDismiss = (
  ref: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  close: () => void,
) => {
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [ref, open, close]);
};
