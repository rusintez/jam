import * as React from "react";

const PIN_THRESHOLD_PX = 96;

export const distanceFromBottom = (node: HTMLElement) =>
  Math.max(0, node.scrollHeight - node.scrollTop - node.clientHeight);

export const useAutoScroll = (scrollKey: string) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const pinnedRef = React.useRef(true);

  const onScroll = React.useCallback(() => {
    const node = containerRef.current;
    if (!node) return;
    pinnedRef.current = distanceFromBottom(node) <= PIN_THRESHOLD_PX;
  }, []);

  React.useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node || !scrollKey) return;
    pinnedRef.current = true;
    node.scrollTop = node.scrollHeight;
  }, [scrollKey]);

  React.useEffect(() => {
    const node = containerRef.current;
    const content = contentRef.current;
    if (!node || !content || typeof ResizeObserver === "undefined") return;
    const stickToBottom = () => {
      if (pinnedRef.current) node.scrollTop = node.scrollHeight;
    };
    const observer = new ResizeObserver(stickToBottom);
    observer.observe(content);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { containerRef, contentRef, onScroll };
};
