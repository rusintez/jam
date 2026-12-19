import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { XIcon } from "lucide-react";
import { shell } from "../../shell";
import { capabilitiesForAccount } from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { ThreadActions } from "../thread/ThreadActions";
import { ContextAssets } from "./ContextAssets";
import { ContextChangedFiles } from "./ContextChangedFiles";
import { ContextParticipants } from "./ContextParticipants";
import { ContextStats } from "./ContextStats";
import { ContextSchedules } from "./ContextSchedules";
import { ContextWorkspaces } from "./ContextWorkspaces";
import { useContextPanelDismiss } from "./use-context-dismiss";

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

type IContextBodyProps = {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  principal: boolean;
  refreshThread: () => Promise<void>;
  onCreateSandbox: (
    name: string,
    linkToThread: boolean,
  ) => Promise<string | null>;
  onLinkSandbox: (sandboxId: string) => Promise<string | null>;
};

function ContextBody(props: IContextBodyProps) {
  const { state, api, transport, principal, refreshThread } = props;
  const snapshot = state.snapshot;
  const me = state.me;
  if (!snapshot || !me) return null;
  return (
    <div className="shell-context-content">
      <ContextStats state={state} />
      <ContextParticipants
        state={state}
        api={api}
        transport={transport}
        onRefresh={refreshThread}
      />
      <ContextWorkspaces
        state={state}
        transport={transport}
        onRefresh={refreshThread}
        onCreate={props.onCreateSandbox}
        onLink={props.onLinkSandbox}
      />
      <ContextAssets state={state} api={api} transport={transport} />
      <ContextSchedules
        transport={transport}
        threadId={snapshot.thread.id}
        userId={me.user.id}
        principal={principal}
        refreshKey={snapshot.messages.length}
      />
      <ContextChangedFiles
        state={state}
        transport={transport}
        canRead={principal}
      />
      <ContextNotes readOnly={snapshot.thread.readOnly} principal={principal} />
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
  const threadId = snapshot?.thread.id ?? "";
  useContextPanelDismiss(api.closeContext);
  const refreshThread = React.useCallback(async () => {
    if (!threadId || !transport.getThreadSnapshot) return;
    api.setSnapshot(await transport.getThreadSnapshot(threadId));
  }, [api, threadId, transport]);
  if (!snapshot || !me) return null;
  const capabilities = capabilitiesForAccount(me, state.home);
  return (
    <div className="shell-context-inner">
      <ContextHeader state={state} api={api} onClose={api.closeContext} />
      <ScrollArea className="shell-context-scroll">
        <ContextBody
          state={state}
          api={api}
          transport={transport}
          principal={capabilities.principal}
          refreshThread={refreshThread}
          onCreateSandbox={onCreateSandbox}
          onLinkSandbox={onLinkSandbox}
        />
      </ScrollArea>
    </div>
  );
}
