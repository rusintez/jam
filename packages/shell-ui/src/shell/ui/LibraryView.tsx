import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import type {
  IResource,
  ISandboxSummary,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import {
  FileTextIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  PaletteIcon,
  PlugIcon,
  PlusIcon,
  SparklesIcon,
  TerminalIcon,
  type LucideIcon,
} from "lucide-react";
import { sandboxRoleLabel, sandboxStatusLabel } from "../engine/sandboxes";
import { McpAccessSection } from "./McpAccessSection";
import { NewSandboxDialog } from "./NewSandboxDialog";
import type { IShellTransport } from "../transport/types";

const RESOURCE_ICONS: Record<string, LucideIcon> = {
  jam_board: LayoutDashboardIcon,
  connector: PlugIcon,
  file: FileTextIcon,
  site: GlobeIcon,
  design: PaletteIcon,
  mailbox: MailIcon,
  vault: KeyRoundIcon,
  secret: KeyRoundIcon,
  skill: SparklesIcon,
  other: FileTextIcon,
};

function LibraryHeader({
  onCreate,
}: {
  onCreate: (name: string) => Promise<string | null>;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <header className="shell-page-header">
      <div>
        <p className="shell-eyebrow">Principal only</p>
        <h1>Library</h1>
        <span>
          Manage workspace sandboxes and the resources agents can use.
        </span>
      </div>
      <div className="shell-library-actions">
        <Button data-variant="solid" onClick={() => setOpen(true)}>
          <PlusIcon size={14} aria-hidden="true" />
          New sandbox
        </Button>
      </div>
      <NewSandboxDialog
        key={open ? "open" : "closed"}
        open={open}
        onClose={() => setOpen(false)}
        onSubmit={onCreate}
        description="Spin up a sandbox for this workspace. Link it into threads from thread context."
      />
    </header>
  );
}

function SandboxCard({ sandbox }: { sandbox: ISandboxSummary }) {
  return (
    <article className="shell-library-card" data-kind="sandbox">
      <span className="shell-library-glyph" aria-hidden="true">
        <TerminalIcon size={16} />
      </span>
      <div className="shell-library-card-title">
        <strong>{sandbox.name}</strong>
        {sandbox.isDefault ? <span className="shell-pill">Default</span> : null}
      </div>
      <span>{sandboxRoleLabel(sandbox)}</span>
      <span className="shell-sandbox-card-status">
        {sandboxStatusLabel(sandbox.status)}
      </span>
    </article>
  );
}

function ResourceCard({ resource }: { resource: IResource }) {
  const Icon = RESOURCE_ICONS[resource.kind] ?? FileTextIcon;
  return (
    <article className="shell-library-card">
      <span className="shell-library-glyph" aria-hidden="true">
        <Icon size={16} />
      </span>
      <strong>{resource.name}</strong>
      <span>{resource.kind.replaceAll("_", " ")}</span>
    </article>
  );
}

function SandboxesSection({ home }: { home: IWorkspaceHome }) {
  return (
    <section className="shell-library-section">
      <div className="shell-library-section-head">
        <h2>Sandboxes</h2>
        <span>{home.sandboxes.length}</span>
      </div>
      {home.sandboxes.length === 0 ? (
        <p className="shell-library-empty">
          No sandbox yet. Create one to give Astra an execution workspace.
        </p>
      ) : (
        <div className="shell-library-grid">
          {home.sandboxes.map(sandbox => (
            <SandboxCard key={sandbox.id} sandbox={sandbox} />
          ))}
        </div>
      )}
    </section>
  );
}

function ResourcesSection({ resources }: { resources: readonly IResource[] }) {
  return (
    <section className="shell-library-section">
      <div className="shell-library-section-head">
        <h2>Resources</h2>
        <span>{resources.length}</span>
      </div>
      {resources.length === 0 ? (
        <p className="shell-library-empty">
          Connectors, boards, files, and other resources will appear here.
        </p>
      ) : (
        <div className="shell-library-grid">
          {resources.map(resource => (
            <ResourceCard key={resource.id} resource={resource} />
          ))}
        </div>
      )}
    </section>
  );
}

export function LibraryView({
  state,
  transport,
  onCreateSandbox,
}: {
  state: { home: IWorkspaceHome | null };
  transport?: IShellTransport;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
}) {
  const home = state.home;
  if (!home) {
    return (
      <div className="shell-library-view">
        <p className="shell-library-empty">Loading library…</p>
      </div>
    );
  }
  return (
    <div className="shell-library-view">
      <LibraryHeader onCreate={name => onCreateSandbox(name, false)} />
      <SandboxesSection home={home} />
      <ResourcesSection resources={home.resources ?? []} />
      <McpAccessSection transport={transport} />
      <p className="shell-library-note">
        Members never get Library access; sandboxes and resources become visible
        to them only when shared into a thread.
      </p>
    </div>
  );
}
