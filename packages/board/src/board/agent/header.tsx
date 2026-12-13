import * as React from "react";
import { compactAgent } from "./api";

function CompactIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="4" rx="1.5" />
      <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
      <path d="M10 14h4" />
    </svg>
  );
}

export function AgentHeader({
  onClose,
  onCompact,
  compacting,
  busy,
  onStop,
}: {
  onClose: () => void;
  onCompact: () => void;
  compacting: boolean;
  busy: boolean;
  onStop: () => void;
}) {
  return (
    <header>
      <div>
        <h2>Board agent</h2>
        <span>Reads the board and applies edits.</span>
      </div>
      <div className="board-agent-header-actions">
        {busy ? (
          <button type="button" className="board-agent-stop" onClick={onStop}>
            Stop
          </button>
        ) : null}
        <button
          type="button"
          className="board-agent-compact"
          disabled={compacting}
          aria-label={compacting ? "Compacting context" : "Compact context"}
          title={compacting ? "Compacting…" : "Compact context"}
          onClick={onCompact}
        >
          {compacting ? "…" : <CompactIcon />}
        </button>
        <button type="button" aria-label="Close agent" onClick={onClose}>
          ×
        </button>
      </div>
    </header>
  );
}

export function useCompact(
  docId: string | undefined,
  setError: React.Dispatch<React.SetStateAction<string>>,
) {
  const [compacting, setCompacting] = React.useState(false);
  const compact = async () => {
    if (!docId || compacting) return;
    setCompacting(true);
    setError("");
    try {
      await compactAgent(docId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not compact context",
      );
    } finally {
      setCompacting(false);
    }
  };
  return { compacting, compact };
}
