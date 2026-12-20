import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import type { IThreadSummary } from "@uikit/shell-api/contracts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ArchiveIcon, XIcon } from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";

type ShellApi = TypesOf<typeof shell>["api"];

function ArchiveThreadHeader({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">Archive thread</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          Hide “{title}” from the sidebar and inbox. It stays stored for the
          archive view.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close thread archive dialog" onClick={onClose}>
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function useThreadArchive(
  thread: IThreadSummary,
  active: boolean,
  transport: IShellTransport,
  api: ShellApi,
  onClose: () => void,
) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const archive = () => {
    if (!transport.archiveThread || busy) return;
    setBusy(true);
    setError("");
    void transport
      .archiveThread(thread.id)
      .then(updated => {
        api.applyAccountEvent({ type: "thread.updated", thread: updated });
        if (active) api.selectNav("inbox");
        setBusy(false);
        onClose();
      })
      .catch(cause => {
        setError(cause instanceof Error ? cause.message : "Could not archive");
        setBusy(false);
      });
  };
  return { busy, error, archive };
}

export function ThreadArchiveSection({
  thread,
  active,
  transport,
  api,
}: {
  thread: IThreadSummary;
  active: boolean;
  transport: IShellTransport;
  api: ShellApi;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <section className="shell-settings-section">
        <div className="shell-settings-section-head">
          <h2>Archive thread</h2>
          <span>
            Hide this thread from the sidebar and inbox. It stays stored for the
            archive view.
          </span>
        </div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <ArchiveIcon size={14} aria-hidden="true" />
          Archive thread
        </Button>
      </section>
      {open ? (
        <ThreadArchiveDialog
          thread={thread}
          active={active}
          transport={transport}
          api={api}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function ThreadArchiveDialog({
  thread,
  active,
  transport,
  api,
  onClose,
}: {
  thread: IThreadSummary;
  active: boolean;
  transport: IShellTransport;
  api: ShellApi;
  onClose: () => void;
}) {
  const state = useThreadArchive(thread, active, transport, api, onClose);
  return (
    <Dialog open onOpenChange={next => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
        <ArchiveThreadHeader title={thread.title} onClose={onClose} />
        {state.error ? (
          <p className="shell-form-error" role="alert">
            {state.error}
          </p>
        ) : null}
        <div className="shell-modal-actions">
          <DialogClose>Cancel</DialogClose>
          <Button disabled={state.busy} onClick={state.archive}>
            <ArchiveIcon size={14} aria-hidden="true" />
            {state.busy ? "Archiving…" : "Archive thread"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
