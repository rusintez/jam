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
import { ContextSandboxActions } from "./ContextSandboxActions";
import { ContextSchedules } from "./ContextSchedules";
import type { IShellTransport } from "../../transport/types";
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
            Workspaces, connectors, files, and boards attached here become
            shared context for this thread.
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

function ContextNotes({
  readOnly,
  principal,
}: {
  readOnly: boolean;
  principal: boolean;
}) {
  return (
    <>
      {readOnly ? (
        <div className="shell-context-note">
          This read-only thread can be linked as reference context from other
          threads later.
        </div>
      ) : null}
      {!principal ? (
        <div className="shell-context-note">
          Member access — resources here are shared by the workspace principal.
          Linking is unavailable.
        </div>
      ) : null}
    </>
  );
}

function ContextMiddle({
  state,
  transport,
  capabilities,
  onCreateSandbox,
  onLinkSandbox,
}: {
  state: ShellState;
  transport: IShellTransport;
  capabilities: ReturnType<typeof capabilitiesForWorkspace>;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
}) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  return (
    <>
      {state.home ? (
        <ContextSandboxActions
          home={state.home}
          linkedResourceIds={snapshot.resourceLinks.map(
            link => link.resourceId,
          )}
          canManage={capabilities.principal}
          onCreate={onCreateSandbox}
          onLink={onLinkSandbox}
        />
      ) : null}
      <ContextSchedules
        transport={transport}
        threadId={snapshot.thread.id}
        userId={state.me?.user.id ?? ""}
        principal={capabilities.principal}
        refreshKey={snapshot.messages.length}
      />
    </>
  );
}

function ContextBody({
  state,
  transport,
  canLink,
  capabilities,
  onCreateSandbox,
  onLinkSandbox,
}: {
  state: ShellState;
  transport: IShellTransport;
  canLink: boolean;
  capabilities: ReturnType<typeof capabilitiesForWorkspace>;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
}) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  return (
    <ScrollAreaViewport className="shell-context-viewport">
      <ScrollAreaContent className="shell-context-content">
        <LinkedResources links={snapshot.resourceLinks} canLink={canLink} />
        <ContextMiddle
          state={state}
          transport={transport}
          capabilities={capabilities}
          onCreateSandbox={onCreateSandbox}
          onLinkSandbox={onLinkSandbox}
        />
        <Separator className="shell-context-separator" />
        <PresenceSection state={state} />
        <ContextNotes
          readOnly={snapshot.thread.readOnly}
          principal={capabilities.principal}
        />
      </ScrollAreaContent>
    </ScrollAreaViewport>
  );
}

export function ContextPanel({
  state,
  api,
  transport,
  onCreateSandbox,
  onLinkSandbox,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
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
        <ContextBody
          state={state}
          transport={transport}
          canLink={canLink}
          capabilities={capabilities}
          onCreateSandbox={onCreateSandbox}
          onLinkSandbox={onLinkSandbox}
        />
        <ScrollAreaScrollbar orientation="vertical" className="shell-scrollbar">
          <ScrollAreaThumb className="shell-scrollbar-thumb" />
        </ScrollAreaScrollbar>
      </ScrollArea>
    </div>
  );
}
