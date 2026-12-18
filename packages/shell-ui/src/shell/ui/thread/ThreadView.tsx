import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import type { IThreadSnapshot } from "@uikit/shell-api/contracts";
import {
  LockIcon,
  MonitorIcon,
  PanelRightIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react";
import { shell } from "../../shell";
import {
  canInviteToThreadUi,
  capabilitiesForWorkspace,
} from "../../engine/permissions";
import { activeRuns } from "../../engine/runs";
import { useContextPanelToggle } from "../use-shell-actions";
import { MessageItem } from "./MessageItem";
import { RunCard } from "./RunCard";
import { useAutoScroll } from "./useAutoScroll";
import { ThreadComposer } from "./ThreadComposer";
import type { IShellTransport } from "../../transport/types";
import {
  ApprovalActionsContext,
  type IApprovalActions,
} from "../../thread/approval-context";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function ThreadCollaborators({
  collaborators,
}: {
  collaborators: IThreadSnapshot["thread"]["collaborators"];
}) {
  if (collaborators.length <= 1) return null;
  return (
    <span
      className="shell-collaborators"
      aria-label={`${collaborators.length} collaborators`}
      title={`${collaborators.length} collaborators`}
    >
      <UsersIcon size={14} aria-hidden="true" />
      <span>{collaborators.length}</span>
    </span>
  );
}

function ThreadActions({ state, api }: { state: ShellState; api: ShellApi }) {
  const me = state.me;
  const thread = state.snapshot?.thread;
  const toggleContext = useContextPanelToggle(api);
  if (!me || !thread) return null;
  const capabilities = capabilitiesForWorkspace(me, state.home);
  const canInvite = canInviteToThreadUi(thread, capabilities);
  return (
    <div className="shell-thread-header-actions">
      <ThreadCollaborators collaborators={thread.collaborators} />
      {canInvite ? (
        <Button onClick={() => api.openInvite()}>
          <UserPlusIcon size={14} aria-hidden="true" />
          Invite
        </Button>
      ) : null}
      <Button
        className="shell-studio-toggle"
        data-open={state.studioOpen ? "" : undefined}
        aria-label="Toggle Studio"
        title="Studio"
        onClick={() => api.toggleStudio()}
      >
        <MonitorIcon size={14} aria-hidden="true" />
        Studio
      </Button>
      <Tooltip>
        <TooltipTrigger
          className="shell-context-toggle"
          aria-label="Toggle thread context"
          onClick={toggleContext}
        >
          <PanelRightIcon size={15} />
        </TooltipTrigger>
        <TooltipContent side="bottom">Thread context</TooltipContent>
      </Tooltip>
    </div>
  );
}

function ThreadHeader({ state, api }: { state: ShellState; api: ShellApi }) {
  const thread = state.snapshot?.thread;
  if (!thread) return null;
  return (
    <header className="shell-thread-header">
      <div className="shell-thread-heading">
        <h1>{thread.title}</h1>
        {thread.readOnly ? (
          <span className="shell-readonly-badge">
            <LockIcon size={11} aria-hidden="true" />
            Read-only
          </span>
        ) : null}
      </div>
      <ThreadActions state={state} api={api} />
    </header>
  );
}

function ThreadTimeline({
  snapshot,
  onCancelRun,
}: {
  snapshot: IThreadSnapshot;
  onCancelRun?: (threadId: string, runId: string) => void;
}) {
  const scrollKey = `${snapshot.thread.id}:${snapshot.messages.length}:${snapshot.runs.length}`;
  const { containerRef, contentRef, onScroll } = useAutoScroll(scrollKey);
  const runs = activeRuns(snapshot.runs).slice(-1);
  return (
    <div className="shell-timeline" ref={containerRef} onScroll={onScroll}>
      <div className="shell-timeline-inner" ref={contentRef}>
        {snapshot.messages.length === 0 && runs.length === 0 ? (
          <div className="shell-empty-thread">
            <h2>{snapshot.thread.title}</h2>
            <p>Start the conversation with your team and Astra.</p>
          </div>
        ) : null}
        {snapshot.messages.map(message => (
          <MessageItem key={message.id} message={message} />
        ))}
        {runs.map(run => (
          <RunCard
            key={run.id}
            run={run}
            onCancel={
              onCancelRun
                ? () => onCancelRun(snapshot.thread.id, run.id)
                : undefined
            }
          />
        ))}
      </div>
    </div>
  );
}

const useThreadApprovalActions = (
  state: ShellState,
  transport: IShellTransport | undefined,
  threadId: string,
): IApprovalActions => {
  const enabled =
    capabilitiesForWorkspace(state.me, state.home).principal &&
    Boolean(transport?.resolveApproval) &&
    Boolean(threadId);
  return React.useMemo(
    () => ({
      enabled,
      resolve: async (approvalId, decision, reason) => {
        if (!transport?.resolveApproval || !threadId) {
          throw new Error("Approvals are unavailable");
        }
        await transport.resolveApproval(threadId, approvalId, decision, reason);
      },
    }),
    [enabled, threadId, transport],
  );
};

export function ThreadView({
  state,
  api,
  transport,
  onSend,
  onCancelRun,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  onSend: () => void;
  onCancelRun?: (threadId: string, runId: string) => void;
}) {
  const snapshot = state.snapshot;
  const approvalActions = useThreadApprovalActions(
    state,
    transport,
    snapshot?.thread.id ?? "",
  );
  if (!snapshot) {
    return (
      <div className="shell-empty-state">
        <span className="shell-spinner" aria-hidden="true" />
        <p>{state.loading ? "Loading thread…" : "Select a thread to begin."}</p>
      </div>
    );
  }
  return (
    <ApprovalActionsContext.Provider value={approvalActions}>
      <div className="shell-thread-view">
        <ThreadHeader state={state} api={api} />
        <ThreadTimeline snapshot={snapshot} onCancelRun={onCancelRun} />
        <ThreadComposer
          state={state}
          api={api}
          transport={transport}
          onSend={onSend}
        />
      </div>
    </ApprovalActionsContext.Provider>
  );
}
