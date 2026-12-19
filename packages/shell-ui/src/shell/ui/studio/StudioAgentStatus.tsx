import * as React from "react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import type { IThreadRun } from "@uikit/shell-api/contracts";
import { friendlyRunStatus } from "../../engine/friendly";
import { StudioThinkingDots } from "./StudioThinkingDots";

export function StudioAgentStatus({ run }: { run: IThreadRun | null }) {
  if (!run || (run.status !== "running" && run.status !== "queued")) {
    return null;
  }
  return (
    <div className="shell-studio-agent-status" role="status" aria-live="polite">
      <StudioThinkingDots />
      <span className="shell-studio-agent-copy">
        <strong>Breezy</strong>
        <Shimmer duration={1.4}>{friendlyRunStatus(run)}</Shimmer>
      </span>
    </div>
  );
}
