import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import { Textarea } from "@ui-sdk/react/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import type { IThreadSnapshot } from "@uikit/shell-api/contracts";
import { LockIcon, PanelRightIcon, SendIcon, UserPlusIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  canInviteToThreadUi,
  canWriteThreadUi,
  capabilitiesForWorkspace,
} from "../../engine/permissions";
import { activeRuns } from "../../engine/runs";
import { avatarOverflow } from "../../engine/threads";
import { Avatar } from "../avatar";
import { MessageItem } from "./MessageItem";
import { RunCard } from "./RunCard";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function ThreadCollaborators({
  collaborators,
}: {
  collaborators: IThreadSnapshot["thread"]["collaborators"];
}) {
  const { visible, overflow } = avatarOverflow(collaborators, 3);
  return (
    <div className="shell-collaborators" aria-label="Thread collaborators">
      {visible.map(person => (
        <Avatar
          key={person.userId}
          name={person.name}
          picture={person.picture}
          small
        />
      ))}
      {overflow > 0 ? (
        <span className="shell-avatar shell-avatar--small shell-avatar--overflow">
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}

function ThreadActions({ state, api }: { state: ShellState; api: ShellApi }) {
  const me = state.me;
  const thread = state.snapshot?.thread;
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
      <Tooltip>
        <TooltipTrigger
          className="shell-context-toggle"
          aria-label="Toggle thread context"
          onClick={() => api.toggleContext()}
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

function ComposerForm({
  state,
  api,
  onSend,
}: {
  state: ShellState;
  api: ShellApi;
  onSend: () => void;
}) {
  return (
    <div className="shell-composer">
      <Textarea
        className="shell-composer-input"
        value={state.composer}
        onValueChange={value => api.setComposer(value)}
        placeholder={
          state.snapshot?.thread.kind === "cos"
            ? "Ask CoS about your inbox, threads, or projects…"
            : "Message the thread…"
        }
        aria-label="Message"
        rows={1}
        autoResize
        submitShortcut="enter"
        onSubmit={() => onSend()}
      />
      <Button
        data-variant="solid"
        aria-label="Send message"
        disabled={!state.composer.trim()}
        onClick={onSend}
      >
        <SendIcon size={15} aria-hidden="true" />
      </Button>
      <span className="shell-composer-hint">
        Enter to send · Shift+Enter for newline
      </span>
    </div>
  );
}

function ReadOnlyBanner() {
  return (
    <div className="shell-readonly-banner">
      <LockIcon size={16} aria-hidden="true" />
      <div>
        <strong>Read-only thread</strong>
        <span>
          This conversation is imported context. Messages, context, and agent
          runs are locked.
        </span>
      </div>
    </div>
  );
}

function Composer({
  state,
  api,
  onSend,
}: {
  state: ShellState;
  api: ShellApi;
  onSend: () => void;
}) {
  const snapshot = state.snapshot;
  const me = state.me;
  if (!snapshot || !me) return null;
  const capabilities = capabilitiesForWorkspace(me, state.home);
  if (snapshot.thread.readOnly) return <ReadOnlyBanner />;
  if (!canWriteThreadUi(snapshot.thread, capabilities)) return null;
  return <ComposerForm state={state} api={api} onSend={onSend} />;
}

function ThreadTimeline({
  snapshot,
  onCancelRun,
}: {
  snapshot: IThreadSnapshot;
  onCancelRun?: (threadId: string, runId: string) => void;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const scrollKey = `${snapshot.messages.length}:${snapshot.runs.length}`;
  React.useEffect(() => {
    const node = listRef.current;
    if (!node || !scrollKey) return;
    node.scrollTop = node.scrollHeight;
  }, [scrollKey]);
  const runs = activeRuns(snapshot.runs);
  return (
    <div className="shell-timeline" ref={listRef}>
      <div className="shell-timeline-inner">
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

export function ThreadView({
  state,
  api,
  onSend,
  onCancelRun,
}: {
  state: ShellState;
  api: ShellApi;
  onSend: () => void;
  onCancelRun?: (threadId: string, runId: string) => void;
}) {
  const snapshot = state.snapshot;
  if (!snapshot) {
    return (
      <div className="shell-empty-state">
        <span className="shell-spinner" aria-hidden="true" />
        <p>{state.loading ? "Loading thread…" : "Select a thread to begin."}</p>
      </div>
    );
  }
  return (
    <div className="shell-thread-view">
      <ThreadHeader state={state} api={api} />
      <ThreadTimeline snapshot={snapshot} onCancelRun={onCancelRun} />
      <Composer state={state} api={api} onSend={onSend} />
    </div>
  );
}
