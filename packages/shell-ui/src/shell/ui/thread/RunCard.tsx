import * as React from "react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import type { IThreadRun } from "@uikit/shell-api/contracts";
import { SparklesIcon } from "lucide-react";
import { friendlyRunStatus } from "../../engine/friendly";
import { MessageParts } from "../../thread/MessageParts";

const runStatusText = (run: IThreadRun): string => {
  if (run.status === "error" && run.error) {
    return `Something went wrong: ${run.error}`;
  }
  return friendlyRunStatus(run);
};

function RunHead({
  run,
  onCancel,
}: {
  run: IThreadRun;
  onCancel?: () => void;
}) {
  const active = run.status === "running" || run.status === "queued";
  return (
    <div className="shell-run-head">
      <span className="shell-run-spark" aria-hidden="true">
        <SparklesIcon size={16} />
      </span>
      <div className="shell-run-title">
        <strong>Breezy</strong>
        {active ? (
          <Shimmer className="shell-run-status-live" duration={1.4}>
            {runStatusText(run)}
          </Shimmer>
        ) : (
          <span>{runStatusText(run)}</span>
        )}
      </div>
      {active ? <span className="shell-run-dots" aria-hidden="true" /> : null}
      {active && onCancel ? (
        <Button size="sm" variant="outline" onClick={onCancel}>
          Stop
        </Button>
      ) : null}
    </div>
  );
}

function RunCardRow({
  run,
  onCancel,
}: {
  run: IThreadRun;
  onCancel?: () => void;
}) {
  return (
    <article className="shell-run-card" data-status={run.status}>
      <RunHead run={run} onCancel={onCancel} />
      {run.parts.length ? (
        <MessageParts parts={run.parts} className="shell-run-parts" />
      ) : (
        <div className="shell-run-skeleton">
          <span />
          <span />
        </div>
      )}
    </article>
  );
}

export const RunCard = React.memo(RunCardRow);
