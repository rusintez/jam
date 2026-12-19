import * as React from "react";

export const INCREMENTAL_LIST_INITIAL = 12;

export const useIncrementalList = (
  total: number,
  initialCount = INCREMENTAL_LIST_INITIAL,
  minVisible = 0,
) => {
  const [revealed, setRevealed] = React.useState(initialCount);
  const visibleCount = Math.min(
    total,
    Math.max(initialCount, revealed, minVisible),
  );
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || visibleCount >= total) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setRevealed(total), 0);
      return () => window.clearTimeout(timer);
    }
    let frame = 0;
    const observer = new IntersectionObserver(
      entries => {
        if (frame || !entries.some(entry => entry.isIntersecting)) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          setRevealed(current => Math.min(total, current + 1));
        });
      },
      { rootMargin: "120px 0px" },
    );
    observer.observe(sentinel);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [total, visibleCount]);
  return { visibleCount, sentinelRef };
};
