import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import type { IThreadResourceLink } from "@uikit/shell-api/contracts";
import {
  BoxIcon,
  FileTextIcon,
  GlobeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  MonitorIcon,
  PaletteIcon,
  PlugIcon,
  PlusIcon,
  SparklesIcon,
  TerminalIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { shell } from "../../shell";
import { sandboxRoleLabel, sandboxStatusLabel } from "../../engine/sandboxes";
import type { IShellTransport } from "../../transport/types";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const RESOURCE_ICONS: Record<string, LucideIcon> = {
  jam_board: LayoutDashboardIcon,
  connector: PlugIcon,
  computer: MonitorIcon,
  sandbox: TerminalIcon,
  file: FileTextIcon,
  site: GlobeIcon,
  design: PaletteIcon,
  mailbox: MailIcon,
  vault: KeyRoundIcon,
  secret: KeyRoundIcon,
  skill: SparklesIcon,
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not update resources";

function LinkedResourceRow({
  link,
  canLink,
  busy,
  onUnlink,
}: {
  link: IThreadResourceLink;
  canLink: boolean;
  busy: boolean;
  onUnlink: () => void;
}) {
  const Icon = RESOURCE_ICONS[link.kind] ?? BoxIcon;
  return (
    <article className="shell-resource-item" data-kind={link.kind}>
      <span className="shell-resource-glyph" aria-hidden="true">
        <Icon size={15} />
      </span>
      <div className="shell-resource-copy">
        <strong>{link.name}</strong>
        <span>
          {link.kind === "sandbox"
            ? sandboxRoleLabel(link)
            : link.kind.replace("_", " ")}
        </span>
        <div className="shell-resource-access">
          {link.kind === "sandbox" ? (
            <span className="shell-pill" data-status={link.status}>
              {sandboxStatusLabel(link.status)}
            </span>
          ) : null}
          {link.access.inspect ? <span>Inspect</span> : null}
          {link.access.use ? <span>Use</span> : null}
          {link.access.write ? <span>Write</span> : null}
        </div>
      </div>
      {canLink ? (
        <button
          type="button"
          className="shell-context-resource-unlink"
          aria-label={`Unlink ${link.name}`}
          title="Unlink resource"
          disabled={busy}
          onClick={onUnlink}
        >
          <XIcon size={12} aria-hidden="true" />
        </button>
      ) : null}
    </article>
  );
}

function LinkedResourcesList({
  links,
  canLink,
  busyId,
  onUnlink,
}: {
  links: readonly IThreadResourceLink[];
  canLink: boolean;
  busyId: string | null;
  onUnlink: (link: IThreadResourceLink) => void;
}) {
  return (
    <div className="shell-resource-list">
      {links.map(link => (
        <LinkedResourceRow
          key={link.resourceId}
          link={link}
          canLink={canLink}
          busy={busyId === link.resourceId}
          onUnlink={() => onUnlink(link)}
        />
      ))}
    </div>
  );
}

function LinkResourceList({
  resources,
  busyId,
  onLink,
}: {
  resources: readonly { id: string; name: string; kind: string }[];
  busyId: string | null;
  onLink: (resourceId: string) => void;
}) {
  if (resources.length === 0) {
    return (
      <p className="shell-library-empty">
        No unlinked workspace resources yet. Create a skill in Library, then
        link it here.
      </p>
    );
  }
  return (
    <div className="shell-link-resource-list">
      {resources.map(resource => (
        <div key={resource.id} className="shell-link-resource-row">
          <div>
            <strong>{resource.name}</strong>
            <span>{resource.kind.replace("_", " ")}</span>
          </div>
          <Button
            disabled={busyId === resource.id}
            onClick={() => onLink(resource.id)}
          >
            {busyId === resource.id ? "Linking…" : "Link"}
          </Button>
        </div>
      ))}
    </div>
  );
}

function LinkResourceDialog({
  open,
  resources,
  busyId,
  onClose,
  onLink,
}: {
  open: boolean;
  resources: readonly { id: string; name: string; kind: string }[];
  busyId: string | null;
  onClose: () => void;
  onLink: (resourceId: string) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-link-dialog">
        <header className="shell-dialog-head">
          <div>
            <DialogTitle className="shell-dialog-title">
              Link resource
            </DialogTitle>
            <DialogDescription className="shell-dialog-description">
              Share a Library resource into this thread so Astra can use it.
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close link resource">
            <XIcon size={15} />
          </DialogClose>
        </header>
        <LinkResourceList
          resources={resources}
          busyId={busyId}
          onLink={onLink}
        />
      </DialogContent>
    </Dialog>
  );
}

const useResourceLinks = (
  api: ShellApi,
  transport: IShellTransport,
  threadId: string,
) => {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const refresh = async () => {
    api.setSnapshot(await transport.getThreadSnapshot(threadId));
  };
  const run = async (
    resourceId: string,
    action: () => Promise<unknown>,
    closeOnSuccess = false,
  ) => {
    if (busyId) return;
    setBusyId(resourceId);
    setError("");
    try {
      await action();
      await refresh();
      if (closeOnSuccess) setDialogOpen(false);
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setBusyId(null);
    }
  };
  const link = (resourceId: string) => {
    if (!transport.linkThreadResource) return;
    void run(
      resourceId,
      () => transport.linkThreadResource!(threadId, resourceId),
      true,
    );
  };
  const unlink = (linkItem: IThreadResourceLink) => {
    if (!transport.unlinkThreadResource) return;
    void run(linkItem.resourceId, () =>
      transport.unlinkThreadResource!(threadId, linkItem.resourceId),
    );
  };
  return { dialogOpen, setDialogOpen, busyId, error, link, unlink };
};

function LinkedResourcesBody({
  links,
  canLink,
  busyId,
  onUnlink,
}: {
  links: readonly IThreadResourceLink[];
  canLink: boolean;
  busyId: string | null;
  onUnlink: (link: IThreadResourceLink) => void;
}) {
  if (links.length === 0) {
    return (
      <div className="shell-context-empty">
        <p>No resources linked yet.</p>
        <span>
          Workspaces, skills, connectors, files, and boards attached here become
          shared context for this thread.
        </span>
      </div>
    );
  }
  return (
    <LinkedResourcesList
      links={links}
      canLink={canLink}
      busyId={busyId}
      onUnlink={onUnlink}
    />
  );
}

function LinkedResourcesSection({
  links,
  available,
  canLink,
  actions,
}: {
  links: readonly IThreadResourceLink[];
  available: readonly { id: string; name: string; kind: string }[];
  canLink: boolean;
  actions: ReturnType<typeof useResourceLinks>;
}) {
  return (
    <section className="shell-context-section">
      <div className="shell-context-section-head">
        <h3>Linked resources</h3>
        <span>{links.length}</span>
      </div>
      {actions.error ? (
        <p className="shell-form-error" role="alert">
          {actions.error}
        </p>
      ) : null}
      <LinkedResourcesBody
        links={links}
        canLink={canLink}
        busyId={actions.busyId}
        onUnlink={actions.unlink}
      />
      {canLink ? (
        <Button
          className="shell-link-resource-button"
          onClick={() => actions.setDialogOpen(true)}
        >
          <PlusIcon size={13} aria-hidden="true" />
          Link resource
        </Button>
      ) : null}
      <LinkResourceDialog
        open={actions.dialogOpen}
        resources={available}
        busyId={actions.busyId}
        onClose={() => actions.setDialogOpen(false)}
        onLink={actions.link}
      />
    </section>
  );
}

export function ContextLinkedResources({
  state,
  api,
  transport,
  canLink,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  canLink: boolean;
}) {
  const snapshot = state.snapshot;
  const actions = useResourceLinks(api, transport, snapshot?.thread.id ?? "");
  if (!snapshot) return null;
  const linkedIds = new Set(
    snapshot.resourceLinks.map(link => link.resourceId),
  );
  const available = (state.home?.resources ?? []).filter(
    resource => !linkedIds.has(resource.id),
  );
  return (
    <LinkedResourcesSection
      links={snapshot.resourceLinks}
      available={available}
      canLink={canLink}
      actions={actions}
    />
  );
}
