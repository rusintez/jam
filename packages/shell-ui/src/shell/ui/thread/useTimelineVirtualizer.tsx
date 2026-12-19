import * as React from "react";
import {
  createVirtualizer,
  type VirtualItem,
  type Virtualizer,
} from "@ui-sdk/core";
import { estimateTimelineRow, type ITimelineRow } from "../../engine/timeline";

export type ITimelineView = {
  items: VirtualItem[];
  size: number;
};

export type ITimelineEngine = {
  virtual: Virtualizer;
  rows: readonly ITimelineRow[];
  margin: number;
  setRows: (rows: readonly ITimelineRow[]) => void;
  setMargin: (margin: number) => void;
};

const createTimelineEngine = (): ITimelineEngine => {
  let rows: readonly ITimelineRow[] = [];
  let margin = 0;
  let virtual: Virtualizer | null = null;
  const engine: ITimelineEngine = {
    get virtual() {
      return virtual as Virtualizer;
    },
    get rows() {
      return rows;
    },
    get margin() {
      return margin;
    },
    setRows(next) {
      rows = next;
      virtual?.refresh();
    },
    setMargin(next) {
      margin = next;
    },
  };
  virtual = createVirtualizer({
    count: () => engine.rows.length,
    key: index => engine.rows[index]?.key ?? String(index),
    estimate: index => estimateTimelineRow(engine.rows[index]),
    overscan: 6,
    get scrollMargin() {
      return engine.margin;
    },
  });
  return engine;
};

export const useTimelineVirtualizer = () => {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);
  const [engine] = React.useState(createTimelineEngine);
  const [view, setView] = React.useState<ITimelineView>({
    items: [],
    size: 0,
  });
  const sync = React.useCallback(() => {
    const items = engine.virtual.items();
    const size = engine.virtual.size();
    setView(current =>
      current.items === items && current.size === size
        ? current
        : { items, size },
    );
  }, [engine]);
  React.useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    engine.setMargin(
      Number.parseFloat(getComputedStyle(scroller).paddingTop) || 0,
    );
    const unsubscribe = engine.virtual.subscribe(sync);
    const disconnect = engine.virtual.connect(scroller);
    return () => {
      unsubscribe();
      disconnect();
    };
  }, [engine, sync]);
  return { engine, virtual: engine.virtual, view, scrollerRef, innerRef };
};
