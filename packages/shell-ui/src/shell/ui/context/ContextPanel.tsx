import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
import { Separator } from "@ui-sdk/react/separator";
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
import { capabilitiesForWorkspace } from "../../engine/permissions";
import { sandboxRoleLabel, sandboxStatusLabel } from "../../engine/sandboxes";
import { canLinkResourceUiStub } from "./context-capabilities";
import { useContextPanelToggle } from "../use-shell-actions";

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

function ContextHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="shell-context-head">
      <div>
        <h2>Thread context</h2>
        <span>Resources linked to this conversation</span>
      </div>
      <Button
        className="shell-context-close"
        aria-label="Close context"
        onClick={onClose}
      >
        <XIcon size={15} />
      </Button>
    </div>
  );
}

function SandboxItem({ link }: { link: IThreadResourceLink }) {
  return (
    <article className="shell-resource-item" data-kind="sandbox">
      <span className="shell-resource-glyph" aria-hidden="true">
        <TerminalIcon size={15} />
      </span>
      <div className="shell-resource-copy">
        <strong>{link.name}</strong>
        <span>{sandboxRoleLabel(link)}</span>
        <div className="shell-resource-access">
          <span className="shell-pill" data-status={link.status}>
            {sandboxStatusLabel(link.status)}
          </span>
          {link.access.use ? <span>Use</span> : null}
          {link.access.write ? <span>Write</span> : null}
        </div>
      </div>
    </article>
  );
}

function ResourceItem({ link }: { link: IThreadResourceLink }) {
  if (link.kind === "sandbox") return <SandboxItem link={link} />;
  const Icon = RESOURCE_ICONS[link.kind] ?? BoxIcon;
  return (
    <article className="shell-resource-item">
      <span className="shell-resource-glyph" aria-hidden="true">
        <Icon size={15} />
      </span>
      <div className="shell-resource-copy">
        <strong>{link.name}</strong>
        <span>{link.kind.replace("_", " ")}</span>
        <div className="shell-resource-access">
          {link.access.inspect ? <span>Inspect</span> : null}
          {link.access.use ? <span>Use</span> : null}
          {link.access.write ? <span>Write</span> : null}
        </div>
      </div>
    </article>
  );
}

function LinkedResources({
  links,
  canLink,
}: {
  links: readonly IThreadResourceLink[];
  canLink: boolean;
}) {
  return (
    <section className="shell-context-section">
      <div className="shell-context-section-head">
        <h3>Linked resources</h3>
        <span>{links.length}</span>
      </div>
      {links.length === 0 ? (
        <div className="shell-context-empty">
          <p>No resources linked yet.</p>
          <span>
            Sandboxes, connectors, files, and boards attached here become shared
            context for this thread.
          </span>
        </div>
      ) : (
        <div className="shell-resource-list">
          {links.map(link => (
            <ResourceItem key={link.resourceId} link={link} />
          ))}
        </div>
      )}
      {canLink ? (
        <Button
          className="shell-link-resource-button"
          disabled
          title="Resource linking arrives with the Library milestone"
        >
          <PlusIcon size={13} aria-hidden="true" />
          Link resource
        </Button>
      ) : null}
    </section>
  );
}

function PresenceSection({ state }: { state: ShellState }) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  return (
    <section className="shell-context-section">
      <div className="shell-context-section-head">
        <h3>Participants</h3>
        <span>{snapshot.presence.length}</span>
      </div>
      <div className="shell-presence-list">
        {snapshot.presence.map(person => (
          <div className="shell-presence-row" key={person.userId}>
            <span
              className="shell-presence-dot"
              style={{ background: person.color ?? "#6d5efc" }}
            />
            <span>{person.name}</span>
            <span className="shell-pill">Online</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ContextPanel({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const snapshot = state.snapshot;
  const me = state.me;
  const toggleContext = useContextPanelToggle(api);
  if (!snapshot || !me) return null;
  const capabilities = capabilitiesForWorkspace(me, state.home);
  const canLink = canLinkResourceUiStub(capabilities, snapshot.thread);
  return (
    <div className="shell-context-inner">
      <ContextHeader onClose={toggleContext} />
      <ScrollArea className="shell-context-scroll">
        <ScrollAreaViewport className="shell-context-viewport">
          <ScrollAreaContent className="shell-context-content">
            <LinkedResources links={snapshot.resourceLinks} canLink={canLink} />
            <Separator className="shell-context-separator" />
            <PresenceSection state={state} />
            {snapshot.thread.readOnly ? (
              <div className="shell-context-note">
                This read-only thread can be linked as reference context from
                other threads later.
              </div>
            ) : null}
            {!capabilities.principal ? (
              <div className="shell-context-note">
                Member access — resources here are shared by the workspace
                principal. Linking is unavailable.
              </div>
            ) : null}
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar orientation="vertical" className="shell-scrollbar">
          <ScrollAreaThumb className="shell-scrollbar-thumb" />
        </ScrollAreaScrollbar>
      </ScrollArea>
    </div>
  );
}
