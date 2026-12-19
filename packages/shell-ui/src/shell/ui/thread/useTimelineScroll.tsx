import * as React from "react";
import type { ITimelineRow } from "../../engine/timeline";
import type { ITimelineEngine } from "./useTimelineVirtualizer";

const PIN_THRESHOLD_PX = 96;
const LOAD_OLDER_THRESHOLD_PX = 480;

export type IViewportAnchor = { key: string; offset: number };

const distanceFromBottom = (node: HTMLElement) =>
  Math.max(0, node.scrollHeight - node.scrollTop - node.clientHeight);

type ICaptureInput = {
  engine: ITimelineEngine;
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  anchorRef: React.RefObject<IViewportAnchor | null>;
};

export const useCaptureAnchor = (input: ICaptureInput) => {
  const { engine, scrollerRef, anchorRef } = input;
  return React.useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const top = scroller.scrollTop;
    const margin = engine.margin;
    const items = engine.virtual.items();
    const item =
      items.find(entry => {
        const candidate = engine.rows[entry.index];
        return (
          candidate?.kind !== "day" && margin + entry.start + entry.size > top
        );
      }) ?? items.find(entry => engine.rows[entry.index]?.kind !== "day");
    const row = item ? engine.rows[item.index] : undefined;
    anchorRef.current =
      item && row ? { key: row.key, offset: top - margin - item.start } : null;
  }, [anchorRef, engine, scrollerRef]);
};

const useRestoreAnchor = (input: {
  engine: ITimelineEngine;
  rows: readonly ITimelineRow[];
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  anchorRef: React.RefObject<IViewportAnchor | null>;
}) => {
  const { engine, rows, scrollerRef, anchorRef } = input;
  return React.useCallback(() => {
    const anchor = anchorRef.current;
    anchorRef.current = null;
    if (!anchor) return false;
    const index = rows.findIndex(row => row.key === anchor.key);
    const scroller = scrollerRef.current;
    if (index < 0 || !scroller) return false;
    engine.virtual.scrollToIndex(index, { align: "start" });
    scroller.scrollTop += engine.margin + anchor.offset;
    return true;
  }, [anchorRef, engine, rows, scrollerRef]);
};

const useStickToBottom = (input: {
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  innerRef: React.RefObject<HTMLDivElement | null>;
  pinnedRef: React.RefObject<boolean>;
}) => {
  const { scrollerRef, innerRef, pinnedRef } = input;
  React.useEffect(() => {
    const scroller = scrollerRef.current;
    const inner = innerRef.current;
    if (!scroller || !inner || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) scroller.scrollTop = scroller.scrollHeight;
    });
    observer.observe(scroller);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [innerRef, pinnedRef, scrollerRef]);
};

const useScrollHandler = (input: {
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  pinnedRef: React.RefObject<boolean>;
  loadOlder: () => void;
}) => {
  const { scrollerRef, pinnedRef, loadOlder } = input;
  return React.useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    pinnedRef.current = distanceFromBottom(scroller) <= PIN_THRESHOLD_PX;
    if (!pinnedRef.current && scroller.scrollTop <= LOAD_OLDER_THRESHOLD_PX) {
      loadOlder();
    }
  }, [loadOlder, pinnedRef, scrollerRef]);
};

export const useTimelineScroll = (input: {
  engine: ITimelineEngine;
  rows: readonly ITimelineRow[];
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  innerRef: React.RefObject<HTMLDivElement | null>;
  anchorRef: React.RefObject<IViewportAnchor | null>;
  loadOlder: () => void;
}) => {
  const { engine, rows, scrollerRef, innerRef, anchorRef, loadOlder } = input;
  const pinnedRef = React.useRef(true);
  const pendingBottomRef = React.useRef(true);
  const restoreAnchor = useRestoreAnchor({
    engine,
    rows,
    scrollerRef,
    anchorRef,
  });
  useStickToBottom({ scrollerRef, innerRef, pinnedRef });
  React.useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (restoreAnchor()) return;
    if (pendingBottomRef.current) {
      scroller.scrollTop = scroller.scrollHeight;
      pendingBottomRef.current = false;
      pinnedRef.current = true;
      return;
    }
    if (pinnedRef.current) scroller.scrollTop = scroller.scrollHeight;
  }, [restoreAnchor, scrollerRef]);
  const onScroll = useScrollHandler({ scrollerRef, pinnedRef, loadOlder });
  return { onScroll };
};
