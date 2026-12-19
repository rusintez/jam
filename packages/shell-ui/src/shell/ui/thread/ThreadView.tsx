import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { shell } from "../../shell";
import { capabilitiesForWorkspace } from "../../engine/permissions";
import { ThreadHeader } from "./ThreadHeader";
import { ThreadPlanCard } from "./ThreadPlanCard";
import { ThreadTimeline } from "./ThreadTimeline";
import { ThreadComposer } from "./ThreadComposer";
import type { IShellTransport } from "../../transport/types";
import {
  ApprovalActionsContext,
  type IApprovalActions,
} from "../../thread/approval-context";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import {
  followUpSuggestions,
  starterSuggestions,
} from "../../engine/suggestions";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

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
  onSend: (text?: string) => void;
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
      <ThreadViewBody
        state={state}
        api={api}
        transport={transport}
        snapshot={snapshot}
        onSend={onSend}
        onCancelRun={onCancelRun}
      />
    </ApprovalActionsContext.Provider>
  );
}

function FollowUpStrip({
  suggestions,
  onSelect,
}: {
  suggestions: readonly string[];
  onSelect: (text: string) => void;
}) {
  if (suggestions.length === 0) return null;
  return (
    <div className="shell-followups">
      <Suggestions className="shell-thread-suggestions">
        {suggestions.map(suggestion => (
          <Suggestion
            key={suggestion}
            suggestion={suggestion}
            onClick={onSelect}
          />
        ))}
      </Suggestions>
    </div>
  );
}

function ThreadViewBody({
  state,
  api,
  transport,
  snapshot,
  onSend,
  onCancelRun,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  snapshot: NonNullable<ShellState["snapshot"]>;
  onSend: (text?: string) => void;
  onCancelRun?: (threadId: string, runId: string) => void;
}) {
  return (
    <div className="shell-thread-view">
      <ThreadHeader state={state} api={api} transport={transport} />
      <ThreadPlanCard plan={snapshot.plan} />
      <ThreadTimeline
        key={snapshot.thread.id}
        snapshot={snapshot}
        transport={transport}
        suggestions={starterSuggestions(snapshot, state.home)}
        onCancelRun={onCancelRun}
        onSuggestion={text => onSend(text)}
      />
      <FollowUpStrip
        suggestions={followUpSuggestions(snapshot, state.home)}
        onSelect={text => onSend(text)}
      />
      <ThreadComposer
        state={state}
        api={api}
        transport={transport}
        onSend={onSend}
      />
    </div>
  );
}
