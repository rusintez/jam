import * as React from "react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import type { IThreadRun } from "@uikit/shell-api/contracts";
import { SparklesIcon } from "lucide-react";
import { friendlyRunStatus } from "../../engine/friendly";

export function StudioAgentStatus({ run }: { run: IThreadRun | null }) {
  if (!run || (run.status !== "running" && run.status !== "queued")) {
    return null;
  }
  return (
    <div className="shell-studio-agent-status" role="status" aria-live="polite">
      <span className="shell-studio-agent-icon" aria-hidden="true">
        <SparklesIcon size={13} />
      </span>
      <span className="shell-studio-agent-copy">
        <strong>Astra</strong>
        <Shimmer duration={1.4}>{friendlyRunStatus(run)}</Shimmer>
      </span>
      <span className="shell-run-dots" aria-hidden="true" />
    </div>
  );
}
