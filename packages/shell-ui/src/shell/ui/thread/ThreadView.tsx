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

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const applySuggestion = (api: ShellApi, text: string) => {
  api.setComposer(text);
  globalThis.requestAnimationFrame(() => {
    document
      .querySelector<HTMLTextAreaElement>(".shell-composer-input")
      ?.focus();
  });
};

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
        <ThreadHeader state={state} api={api} transport={transport} />
        <ThreadPlanCard plan={snapshot.plan} />
        <ThreadTimeline
          key={snapshot.thread.id}
          snapshot={snapshot}
          transport={transport}
          onCancelRun={onCancelRun}
          onSuggestion={text => applySuggestion(api, text)}
        />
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
