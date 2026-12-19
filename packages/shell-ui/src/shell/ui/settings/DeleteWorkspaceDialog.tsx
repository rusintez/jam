import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { XIcon } from "lucide-react";

function DeleteHeader({
  name,
  onClose,
}: {
  name: string;
  onClose: () => void;
}) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">Delete {name}?</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          This deletes its projects, threads, Library resources, files, sites,
          and sandboxes. This cannot be undone.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close delete workspace" onClick={onClose}>
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

const useDeleteWorkspace = (
  onClose: () => void,
  onConfirm: () => Promise<string | null>,
) => {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const confirm = () => {
    if (busy) return;
    setBusy(true);
    setError("");
    void onConfirm().then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return { busy, error, confirm };
};

export function DeleteWorkspaceDialog({
  name,
  onClose,
  onConfirm,
}: {
  name: string;
  onClose: () => void;
  onConfirm: () => Promise<string | null>;
}) {
  const { busy, error, confirm } = useDeleteWorkspace(onClose, onConfirm);
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
        <DeleteHeader name={name} onClose={onClose} />
        {error ? (
          <p className="shell-form-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="shell-modal-actions">
          <span />
          <div className="shell-skill-actions-right">
            <DialogClose>Cancel</DialogClose>
            <Button disabled={busy} onClick={confirm}>
              {busy ? "Deleting…" : "Delete workspace"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
