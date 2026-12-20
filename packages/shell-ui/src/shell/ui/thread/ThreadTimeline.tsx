import * as React from "react";
import type { Virtualizer } from "@ui-sdk/core";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import type { IThreadSnapshot } from "@uikit/shell-api/contracts";
import { activeRuns } from "../../engine/runs";
import {
  buildTimelineRows,
  mergeThreadMessages,
  type ITimelineRow,
} from "../../engine/timeline";
import type { IShellTransport } from "../../transport/types";
import { MemoTimelineRow } from "./ThreadTimelineRow";
import { useInboxRead } from "./useInboxRead";
import { useOlderMessages } from "./useOlderMessages";
import {
  useCaptureAnchor,
  useTimelineScroll,
  type IViewportAnchor,
} from "./useTimelineScroll";
import {
  useTimelineVirtualizer,
  type ITimelineView,
} from "./useTimelineVirtualizer";

function TimelineStatus({
  loading,
  error,
}: {
  loading: boolean;
  error: string;
}) {
  return (
    <div
      className="shell-timeline-status"
      data-visible={loading || error ? "" : undefined}
      aria-live="polite"
    >
      <span>
        {loading ? <Shimmer>Loading earlier messages…</Shimmer> : error}
      </span>
    </div>
  );
}

function TimelineRows({
  rows,
  view,
  virtual,
  threadId,
  onCancelRun,
}: {
  rows: readonly ITimelineRow[];
  view: ITimelineView;
  virtual: Virtualizer;
  threadId: string;
  onCancelRun?: (threadId: string, runId: string) => void;
}) {
  return (
    <>
      {view.items.map(item => {
        const row = rows[item.index];
        if (!row) return null;
        return (
          <MemoTimelineRow
            key={row.key}
            row={row}
            index={item.index}
            total={rows.length}
            start={item.start}
            virtual={virtual}
            onCancelRun={
              onCancelRun ? runId => onCancelRun(threadId, runId) : undefined
            }
          />
        );
      })}
    </>
  );
}

function TimelineEmpty({
  title,
  suggestions,
  onSuggestion,
}: {
  title: string;
  suggestions: readonly string[];
  onSuggestion?: (text: string) => void;
}) {
  return (
    <div className="shell-empty-thread">
      <h2>{title}</h2>
      <p>Start the conversation with your team and Breezy.</p>
      {onSuggestion && suggestions.length > 0 ? (
        <Suggestions className="shell-thread-suggestions">
          {suggestions.map(suggestion => (
            <Suggestion
              key={suggestion}
              suggestion={suggestion}
              onClick={onSuggestion}
            />
          ))}
        </Suggestions>
      ) : null}
    </div>
  );
}

type ITimelineBodyProps = {
  title: string;
  threadId: string;
  suggestions: readonly string[];
  onSuggestion?: (text: string) => void;
  virtual: Virtualizer;
  view: ITimelineView;
  rows: readonly ITimelineRow[];
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  innerRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  status: { loading: boolean; error: string };
  onCancelRun?: (threadId: string, runId: string) => void;
};

function TimelineBody({
  title,
  threadId,
  suggestions,
  onSuggestion,
  virtual,
  view,
  rows,
  scrollerRef,
  innerRef,
  onScroll,
  status,
  onCancelRun,
}: ITimelineBodyProps) {
  return (
    <div
      className="shell-timeline"
      ref={scrollerRef}
      onScroll={onScroll}
      role="log"
      aria-label="Thread timeline"
    >
      <TimelineStatus loading={status.loading} error={status.error} />
      <div
        ref={innerRef}
        className="shell-timeline-inner"
        role="list"
        style={rows.length ? { height: `${view.size}px` } : undefined}
      >
        {rows.length === 0 ? (
          <TimelineEmpty
            title={title}
            suggestions={suggestions}
            onSuggestion={onSuggestion}
          />
        ) : (
          <TimelineRows
            rows={rows}
            view={view}
            virtual={virtual}
            threadId={threadId}
            onCancelRun={onCancelRun}
          />
        )}
      </div>
    </div>
  );
}

const useThreadTimeline = (
  snapshot: IThreadSnapshot,
  transport: IShellTransport | undefined,
) => {
  const activeRun = activeRuns(snapshot.runs).slice(-1)[0] ?? null;
  const virtualizer = useTimelineVirtualizer();
  const anchorRef = React.useRef<IViewportAnchor | null>(null);
  const captureAnchor = useCaptureAnchor({
    engine: virtualizer.engine,
    scrollerRef: virtualizer.scrollerRef,
    anchorRef,
  });
  const older = useOlderMessages(snapshot, transport, captureAnchor);
  const messages = React.useMemo(
    () => mergeThreadMessages(older.messages, snapshot.messages),
    [older.messages, snapshot.messages],
  );
  const rows = React.useMemo(
    () => buildTimelineRows(messages, activeRun),
    [activeRun, messages],
  );
  React.useLayoutEffect(() => {
    virtualizer.engine.setRows(rows);
  }, [rows, virtualizer.engine]);
  const scroll = useTimelineScroll({
    engine: virtualizer.engine,
    rows,
    scrollerRef: virtualizer.scrollerRef,
    innerRef: virtualizer.innerRef,
    anchorRef,
    loadOlder: older.loadOlder,
  });
  return {
    virtual: virtualizer.virtual,
    view: virtualizer.view,
    rows,
    scrollerRef: virtualizer.scrollerRef,
    innerRef: virtualizer.innerRef,
    onScroll: scroll.onScroll,
    status: { loading: older.loading, error: older.error },
  };
};

export function ThreadTimeline({
  snapshot,
  transport,
  suggestions,
  onCancelRun,
  onSuggestion,
}: {
  snapshot: IThreadSnapshot;
  transport?: IShellTransport;
  suggestions: readonly string[];
  onCancelRun?: (threadId: string, runId: string) => void;
  onSuggestion?: (text: string) => void;
}) {
  const timeline = useThreadTimeline(snapshot, transport);
  useInboxRead(snapshot, timeline.scrollerRef);
  return (
    <TimelineBody
      title={snapshot.thread.title}
      threadId={snapshot.thread.id}
      suggestions={suggestions}
      onSuggestion={onSuggestion}
      virtual={timeline.virtual}
      view={timeline.view}
      rows={timeline.rows}
      scrollerRef={timeline.scrollerRef}
      innerRef={timeline.innerRef}
      onScroll={timeline.onScroll}
      status={timeline.status}
      onCancelRun={onCancelRun}
    />
  );
}
