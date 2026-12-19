import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { IThreadSnapshot } from "@uikit/shell-api/contracts";
import {
  CheckIcon,
  CopyIcon,
  LinkIcon,
  LockIcon,
  MonitorIcon,
  PanelRightIcon,
  UsersIcon,
} from "lucide-react";
import { shell } from "../../shell";
import {
  canInviteToThreadUi,
  capabilitiesForWorkspace,
} from "../../engine/permissions";
import { threadPermalink } from "../../engine/routes";
import { copyText } from "../../engine/clipboard";
import { useContextPanelToggle } from "../use-shell-actions";
import type { IShellTransport } from "../../transport/types";
import { ThreadModelSelector } from "./ThreadModelSelector";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function CollaboratorTarget({
  collaborators,
  canInvite,
  onInvite,
}: {
  collaborators: IThreadSnapshot["thread"]["collaborators"];
  canInvite: boolean;
  onInvite: () => void;
}) {
  const count = collaborators.length;
  const content = (
    <>
      <UsersIcon size={14} aria-hidden="true" />
      <span>{count}</span>
    </>
  );
  if (canInvite) {
    return (
      <Button
        className="shell-collaborators-button"
        aria-label={`Invite people (${count} in thread)`}
        title="Invite people"
        onClick={onInvite}
      >
        {content}
      </Button>
    );
  }
  if (count <= 1) return null;
  return (
    <span
      className="shell-collaborators"
      aria-label={`${count} collaborators`}
      title={`${count} collaborators`}
    >
      {content}
    </span>
  );
}

function ThreadLinkMenu({
  workspaceId,
  threadId,
}: {
  workspaceId: string;
  threadId: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const copy = React.useCallback(() => {
    const url = threadPermalink(
      globalThis.location?.origin ?? "",
      workspaceId,
      threadId,
    );
    void copyText(url).then(ok => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }, [threadId, workspaceId]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            className="shell-header-icon-button"
            aria-label="Share thread link"
            title="Share thread link"
          >
            <LinkIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
      >
        <DropdownMenuItem onClick={copy}>
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          {copied ? "Thread link copied" : "Copy thread link"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThreadActions({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
}) {
  const me = state.me;
  const thread = state.snapshot?.thread;
  const toggleContext = useContextPanelToggle(api);
  if (!me || !thread) return null;
  const capabilities = capabilitiesForWorkspace(me, state.home);
  return (
    <div className="shell-thread-header-actions">
      <ThreadModelSelector state={state} api={api} transport={transport} />
      <CollaboratorTarget
        collaborators={thread.collaborators}
        canInvite={canInviteToThreadUi(thread, capabilities)}
        onInvite={() => api.openInvite()}
      />
      <ThreadLinkMenu workspaceId={thread.workspaceId} threadId={thread.id} />
      <Button
        className="shell-studio-toggle shell-header-icon-button"
        data-open={state.studioOpen ? "" : undefined}
        aria-label="Toggle Studio"
        title="Studio"
        onClick={() => api.toggleStudio()}
      >
        <MonitorIcon size={14} aria-hidden="true" />
      </Button>
      <Tooltip>
        <TooltipTrigger
          className="shell-context-toggle shell-header-icon-button"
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

export function ThreadHeader({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
}) {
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
      <ThreadActions state={state} api={api} transport={transport} />
    </header>
  );
}
