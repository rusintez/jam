import * as React from "react";
import type { IThreadRun } from "@uikit/shell-api/contracts";
import { StudioThinkingDots } from "./StudioThinkingDots";

export function StudioThinkingPill({
  run,
  onStop,
}: {
  run: IThreadRun | null;
  onStop?: () => void;
}) {
  if (!run || (run.status !== "running" && run.status !== "queued")) {
    return null;
  }
  return (
    <div
      className="shell-studio-thinking-pill"
      role="status"
      aria-live="polite"
    >
      <StudioThinkingDots />
      <span>Thinking…</span>
      {onStop ? (
        <button
          type="button"
          className="shell-studio-thinking-stop"
          aria-label="Stop agent"
          title="Stop agent"
          onClick={onStop}
        />
      ) : null}
    </div>
  );
}
