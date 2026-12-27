import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { shell } from "../../shell";
import { capabilitiesForThread } from "../../engine/permissions";
import { ThreadPlanCard } from "./ThreadPlanCard";
import { ThreadTimeline } from "./ThreadTimeline";
import { ThreadComposer } from "./ThreadComposer";
import { ThreadWelcome } from "./ThreadWelcome";
import type { IShellTransport } from "../../transport/types";
import {
  ApprovalActionsContext,
  type IApprovalActions,
} from "../../thread/approval-context";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { starterSuggestions } from "../../engine/suggestions";
import { useThreadSuggestions } from "./useThreadSuggestions";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const useThreadApprovalActions = (
  state: ShellState,
  transport: IShellTransport | undefined,
  threadId: string,
): IApprovalActions => {
  const enabled =
    capabilitiesForThread(state.me, state.home, state.snapshot?.thread)
      .principal &&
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
  loading,
  onSelect,
}: {
  suggestions: readonly string[];
  loading: boolean;
  onSelect: (text: string) => void;
}) {
  if (!loading && suggestions.length === 0) return null;
  return (
    <div className="shell-followups" aria-busy={loading || undefined}>
      <Suggestions className="shell-thread-suggestions">
        {loading
          ? [0, 1, 2].map(index => (
              <span
                key={index}
                className="shell-suggestion-skeleton"
                aria-hidden="true"
              />
            ))
          : suggestions.map(suggestion => (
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
  const { suggestions, loading } = useThreadSuggestions(
    snapshot,
    state.home,
    transport,
  );
  return (
    <div className="shell-thread-view">
      <ThreadWelcome state={state} api={api} thread={snapshot.thread} />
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
        suggestions={suggestions}
        loading={loading}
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
