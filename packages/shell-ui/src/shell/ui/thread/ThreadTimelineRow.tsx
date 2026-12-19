import * as React from "react";
import type { Virtualizer } from "@ui-sdk/core";
import type { ITimelineRow } from "../../engine/timeline";
import { MessageItem } from "./MessageItem";
import { RunCard } from "./RunCard";

function TimelineRow({
  row,
  index,
  total,
  start,
  virtual,
  onCancelRun,
}: {
  row: ITimelineRow;
  index: number;
  total: number;
  start: number;
  virtual: Virtualizer;
  onCancelRun?: (runId: string) => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    return virtual.measure(index, node);
  }, [index, virtual]);
  return (
    <div
      ref={ref}
      className="shell-timeline-row"
      role="listitem"
      aria-posinset={index + 1}
      aria-setsize={total}
      style={{ transform: `translateY(${start}px)` }}
    >
      {row.kind === "day" ? (
        <div className="shell-day-divider" role="separator">
          <span>{row.label}</span>
        </div>
      ) : row.kind === "run" ? (
        <RunCard
          run={row.run}
          onCancel={onCancelRun ? () => onCancelRun(row.run.id) : undefined}
        />
      ) : (
        <MessageItem message={row.message} />
      )}
    </div>
  );
}

export const MemoTimelineRow = React.memo(TimelineRow);
