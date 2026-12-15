import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import type { IThreadRun } from "@uikit/shell-api/contracts";
import { SparklesIcon } from "lucide-react";
import { MessageParts } from "../../thread/MessageParts";

const runStatusText = (run: IThreadRun): string => {
  if (run.status === "queued") return "Queued…";
  if (run.status === "running") return "Working…";
  if (run.status === "error") return `Failed: ${run.error ?? "unknown error"}`;
  if (run.status === "aborted") return "Stopped";
  return "Done";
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
        <SparklesIcon size={14} />
      </span>
      <div className="shell-run-title">
        <strong>Astra</strong>
        <span>{runStatusText(run)}</span>
      </div>
      {active ? <span className="shell-run-dots" aria-hidden="true" /> : null}
      {active && onCancel ? (
        <Button className="shell-run-stop" onClick={onCancel}>
          Stop
        </Button>
      ) : null}
    </div>
  );
}

export function RunCard({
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
