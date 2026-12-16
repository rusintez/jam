import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import type { IWorkspaceHome } from "@uikit/shell-api/contracts";
import { PlusIcon, TerminalIcon } from "lucide-react";
import { sandboxRoleLabel, sandboxStatusLabel } from "../../engine/sandboxes";
import { NewSandboxDialog } from "../NewSandboxDialog";

type IProps = {
  home: IWorkspaceHome;
  linkedResourceIds: readonly string[];
  canManage: boolean;
  onCreate: (name: string, linkToThread: boolean) => Promise<string | null>;
  onLink: (sandboxId: string) => Promise<string | null>;
};

function AvailableSandboxRow({
  sandbox,
  onLink,
}: {
  sandbox: IWorkspaceHome["sandboxes"][number];
  onLink: (sandboxId: string) => void;
}) {
  return (
    <div className="shell-available-sandbox">
      <span className="shell-resource-glyph" aria-hidden="true">
        <TerminalIcon size={14} />
      </span>
      <div className="shell-resource-copy">
        <strong>{sandbox.name}</strong>
        <span>
          {sandboxRoleLabel(sandbox)} · {sandboxStatusLabel(sandbox.status)}
        </span>
      </div>
      <Button
        className="shell-sandbox-link-button"
        onClick={() => onLink(sandbox.id)}
      >
        Link
      </Button>
    </div>
  );
}

function SandboxAvailability({
  available,
  onLink,
}: {
  available: IWorkspaceHome["sandboxes"];
  onLink: (sandboxId: string) => void;
}) {
  if (available.length === 0) {
    return (
      <p className="shell-context-copy">
        Every workspace sandbox is linked to this thread.
      </p>
    );
  }
  return (
    <div className="shell-available-sandboxes">
      {available.map(sandbox => (
        <AvailableSandboxRow
          key={sandbox.id}
          sandbox={sandbox}
          onLink={onLink}
        />
      ))}
    </div>
  );
}

function CreateSandboxControl({
  onCreate,
}: {
  onCreate: (name: string) => Promise<string | null>;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        className="shell-new-sandbox-button"
        onClick={() => setOpen(true)}
      >
        <PlusIcon size={13} aria-hidden="true" />
        New sandbox
      </Button>
      <NewSandboxDialog
        key={open ? "open" : "closed"}
        open={open}
        onClose={() => setOpen(false)}
        onSubmit={onCreate}
        description="Spin up a new sandbox for this workspace and link it to this thread so Astra can use it."
      />
    </>
  );
}

export function ContextSandboxActions({
  home,
  linkedResourceIds,
  canManage,
  onCreate,
  onLink,
}: IProps) {
  const [error, setError] = React.useState("");
  if (!canManage) return null;
  const linked = new Set(linkedResourceIds);
  const available = home.sandboxes.filter(sandbox => !linked.has(sandbox.id));
  const link = async (sandboxId: string) => {
    setError("");
    const nextError = await onLink(sandboxId);
    if (nextError) setError(nextError);
  };
  const create = (name: string) => {
    setError("");
    return onCreate(name, true);
  };
  return (
    <section className="shell-context-section shell-sandbox-section">
      <div className="shell-context-section-head">
        <h3>Workspace sandboxes</h3>
        <span>{home.sandboxes.length}</span>
      </div>
      <SandboxAvailability
        available={available}
        onLink={sandboxId => void link(sandboxId)}
      />
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <CreateSandboxControl onCreate={create} />
    </section>
  );
}
