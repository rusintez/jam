import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CheckIcon, CopyIcon, LinkIcon, MonitorIcon } from "lucide-react";
import { shell } from "../../shell";
import { threadPermalink } from "../../engine/routes";
import { copyText } from "../../engine/clipboard";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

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
      setTimeout(() => setCopied(false), 1800);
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

export function ThreadActions({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const thread = state.snapshot?.thread;
  if (!thread) return null;
  return (
    <>
      <ThreadLinkMenu workspaceId={thread.workspaceId} threadId={thread.id} />
      <Button
        className="shell-studio-toggle shell-header-icon-button"
        data-open={state.studioOpen ? "" : undefined}
        aria-label="Toggle Studio"
        title="Studio"
        onClick={() => {
          api.toggleStudio();
          api.closeContext();
        }}
      >
        <MonitorIcon size={14} aria-hidden="true" />
      </Button>
    </>
  );
}
