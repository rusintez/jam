import * as React from "react";
import type { ISandboxSummary } from "@uikit/shell-api/contracts";
import { TerminalIcon } from "lucide-react";
import { sandboxStatusLabel } from "../engine/sandboxes";
import { WorkspaceActionsMenu } from "./WorkspaceActionsMenu";

export function WorkspaceCard({
  sandbox,
  onOpen,
  onDesktop,
  onRename,
  onDelete,
}: {
  sandbox: ISandboxSummary;
  onOpen: () => void;
  onDesktop: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="shell-library-card shell-workspace-card">
      <button
        type="button"
        className="shell-workspace-card-main"
        onClick={onOpen}
      >
        <span className="shell-library-glyph" aria-hidden="true">
          <TerminalIcon size={16} />
        </span>
        <span className="shell-library-card-title">
          <strong>{sandbox.name}</strong>
          {sandbox.isDefault ? (
            <span className="shell-pill">Default</span>
          ) : null}
        </span>
        <span className="shell-sandbox-card-status">
          {sandboxStatusLabel(sandbox.status)}
        </span>
      </button>
      <div className="shell-workspace-card-actions">
        <WorkspaceActionsMenu
          name={sandbox.name}
          includeOpen
          onOpen={onOpen}
          onDesktop={onDesktop}
          onRename={onRename}
          onDelete={onDelete}
        />
      </div>
    </article>
  );
}

export function NewWorkspaceCard({ onNew }: { onNew: () => void }) {
  return (
    <button
      type="button"
      className="shell-library-card shell-workspace-add"
      onClick={onNew}
    >
      <span className="shell-workspace-add-icon" aria-hidden="true">
        +
      </span>
      <strong>New workspace</strong>
      <span>Add another workspace for Breezy.</span>
    </button>
  );
}
