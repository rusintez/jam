import * as React from "react";
import type { IWorkspaceSummary } from "@uikit/shell-api/contracts";
import { workspaceRoleLabel } from "../../engine/workspaces";
import { ChevronIcon, WorkspaceIcon } from "../icons";

const useWorkspaceDismiss = (
  ref: React.RefObject<HTMLDivElement | null>,
  open: boolean,
  onClose: () => void,
) => {
  React.useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onClose);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose, open, ref]);
};

function WorkspaceMenu({
  workspaces,
  currentId,
  isPrincipal,
  onSelect,
  onClose,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
  isPrincipal: boolean;
  onSelect: (workspaceId: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="shell-workspace-menu" role="menu" aria-label="Workspaces">
      {workspaces.map(workspace => (
        <button
          key={workspace.id}
          type="button"
          role="menuitemradio"
          aria-checked={workspace.id === currentId}
          data-active={workspace.id === currentId ? "" : undefined}
          onClick={() => {
            onSelect(workspace.id);
            onClose();
          }}
        >
          <span className="shell-workspace-menu-dot" aria-hidden="true" />
          <span className="shell-workspace-menu-copy">
            <strong>{workspace.name}</strong>
            <span>{workspaceRoleLabel(workspace)}</span>
          </span>
          {workspace.id === currentId ? (
            <span className="shell-check">✓</span>
          ) : null}
        </button>
      ))}
      <div className="shell-workspace-menu-note">
        {isPrincipal
          ? "Workspace management and billing arrive with the API."
          : "You only see workspaces with threads shared with you."}
      </div>
    </div>
  );
}

export function WorkspaceSwitcher({
  workspaces,
  currentId,
  currentName,
  isPrincipal,
  open,
  onToggle,
  onSelect,
  onClose,
}: {
  workspaces: readonly IWorkspaceSummary[];
  currentId: string | null;
  currentName: string;
  isPrincipal: boolean;
  open: boolean;
  onToggle: () => void;
  onSelect: (workspaceId: string) => void;
  onClose: () => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  useWorkspaceDismiss(ref, open, onClose);
  return (
    <div className="shell-workspace-switcher" ref={ref}>
      <button
        type="button"
        className="shell-workspace-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="shell-workspace-mark">{WorkspaceIcon}</span>
        <span className="shell-workspace-label">
          <strong>{currentName || "Workspace"}</strong>
          <span>{isPrincipal ? "Principal" : "Teammate"} workspace</span>
        </span>
        <span className="shell-workspace-chevron">{ChevronIcon}</span>
      </button>
      {open ? (
        <WorkspaceMenu
          workspaces={workspaces}
          currentId={currentId}
          isPrincipal={isPrincipal}
          onSelect={onSelect}
          onClose={onClose}
        />
      ) : null}
    </div>
  );
}
