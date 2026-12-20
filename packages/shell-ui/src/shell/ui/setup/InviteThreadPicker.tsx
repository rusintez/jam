import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { XIcon } from "lucide-react";
import { Avatar } from "../avatar";
import { useWorkspaceSetup } from "./WorkspaceSetupProvider";

function PickerHeader() {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">
          Choose a thread
        </DialogTitle>
        <DialogDescription className="shell-dialog-description">
          Teammates will only get access to the thread you choose.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close thread picker">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function ThreadPickerRow({
  thread,
  onPick,
}: {
  thread: IThreadSummary;
  onPick: () => void;
}) {
  const names =
    thread.collaborators.length > 0
      ? thread.collaborators.map(item => item.name).join(", ")
      : "No teammates yet";
  return (
    <Button
      variant="ghost"
      className="shell-setup-thread-picker-row"
      onClick={onPick}
    >
      <Avatar name={thread.title} small />
      <span className="shell-setup-thread-picker-copy">
        <strong>{thread.title}</strong>
        <span>{names}</span>
      </span>
    </Button>
  );
}

function PickerList({
  threads,
  onPick,
}: {
  threads: readonly IThreadSummary[];
  onPick: (threadId: string) => void;
}) {
  return (
    <div className="shell-setup-thread-picker">
      {threads.map(thread => (
        <ThreadPickerRow
          key={thread.id}
          thread={thread}
          onPick={() => onPick(thread.id)}
        />
      ))}
    </div>
  );
}

export function InviteThreadPicker() {
  const { invitePicker, pickInviteThread, closeInvitePicker } =
    useWorkspaceSetup();
  return (
    <Dialog
      open={Boolean(invitePicker)}
      onOpenChange={next => {
        if (!next) closeInvitePicker();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-invite-dialog"
      >
        <PickerHeader />
        <PickerList threads={invitePicker ?? []} onPick={pickInviteThread} />
        <div className="shell-modal-actions">
          <DialogClose>Cancel</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
