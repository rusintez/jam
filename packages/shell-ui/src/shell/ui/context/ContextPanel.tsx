import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import {
  Context,
  ContextCacheUsage,
  ContextContentBody,
  ContextContentFooter,
  ContextContentHeader,
  ContextInputUsage,
  ContextOutputUsage,
  ContextReasoningUsage,
} from "@/components/ai-elements/context";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { XIcon } from "lucide-react";
import { shell } from "../../shell";
import { capabilitiesForAccount } from "../../engine/permissions";
import { canLinkResourceUiStub } from "./context-capabilities";
import { ContextChangedFiles } from "./ContextChangedFiles";
import { ContextSandboxActions } from "./ContextSandboxActions";
import { ContextLinkedResources } from "./ContextLinkedResources";
import { ContextSchedules } from "./ContextSchedules";
import type { IShellTransport } from "../../transport/types";
import { useContextPanelToggle } from "../use-shell-actions";
import { ThreadActions } from "../thread/ThreadActions";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function ContextHeader({
  state,
  api,
  onClose,
}: {
  state: ShellState;
  api: ShellApi;
  onClose: () => void;
}) {
  return (
    <div className="shell-context-head">
      <div className="shell-context-head-top">
        <div className="shell-context-head-copy">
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
      <div className="shell-context-head-actions">
        <ThreadActions state={state} api={api} />
      </div>
    </div>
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

function ContextUsageSection({ state }: { state: ShellState }) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  const usage = snapshot.runs
    .toReversed()
    .find(run => run.usage !== undefined)?.usage;
  if (!usage) return null;
  const maxTokens = usage.contextWindow ?? 1_000_000;
  return (
    <Context
      usedTokens={usage.totalTokens}
      maxTokens={maxTokens}
      usage={usage}
      modelId={usage.modelId}
    >
      <section className="shell-context-section shell-context-usage">
        <div className="shell-context-section-head">
          <h3>Context</h3>
          <span>{usage.modelId ?? "Run usage"}</span>
        </div>
        <ContextContentHeader className="shell-context-usage-header" />
        <ContextContentBody className="shell-context-usage-body">
          <ContextInputUsage />
          <ContextOutputUsage />
          <ContextReasoningUsage />
          <ContextCacheUsage />
        </ContextContentBody>
        <ContextContentFooter className="shell-context-usage-footer" />
      </section>
    </Context>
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
          Member access — resources here are shared by the account principal.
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
  capabilities: ReturnType<typeof capabilitiesForAccount>;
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

type IContextBodyProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  canLink: boolean;
  capabilities: ReturnType<typeof capabilitiesForAccount>;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
};

function ContextTopSections({
  state,
  api,
  transport,
  canLink,
  capabilities,
}: Pick<
  IContextBodyProps,
  "state" | "api" | "transport" | "canLink" | "capabilities"
>) {
  return (
    <>
      <ContextLinkedResources
        state={state}
        api={api}
        transport={transport}
        canLink={canLink}
      />
      <ContextUsageSection state={state} />
      <ContextChangedFiles
        state={state}
        transport={transport}
        canRead={capabilities.principal}
      />
    </>
  );
}

function ContextBottomSections({
  state,
  transport,
  capabilities,
  onCreateSandbox,
  onLinkSandbox,
}: Pick<
  IContextBodyProps,
  "state" | "transport" | "capabilities" | "onCreateSandbox" | "onLinkSandbox"
>) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  return (
    <>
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
    </>
  );
}

function ContextBody(props: IContextBodyProps) {
  const { state, api, transport, canLink, capabilities } = props;
  return (
    <div className="shell-context-content">
      <ContextTopSections
        state={state}
        api={api}
        transport={transport}
        canLink={canLink}
        capabilities={capabilities}
      />
      <ContextBottomSections
        state={state}
        transport={transport}
        capabilities={capabilities}
        onCreateSandbox={props.onCreateSandbox}
        onLinkSandbox={props.onLinkSandbox}
      />
    </div>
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
  const capabilities = capabilitiesForAccount(me, state.home);
  const canLink = canLinkResourceUiStub(capabilities, snapshot.thread);
  return (
    <div className="shell-context-inner">
      <ContextHeader state={state} api={api} onClose={toggleContext} />
      <ScrollArea className="shell-context-scroll">
        <ContextBody
          state={state}
          api={api}
          transport={transport}
          canLink={canLink}
          capabilities={capabilities}
          onCreateSandbox={onCreateSandbox}
          onLinkSandbox={onLinkSandbox}
        />
      </ScrollArea>
    </div>
  );
}
