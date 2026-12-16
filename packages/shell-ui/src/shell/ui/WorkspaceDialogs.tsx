import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { XIcon } from "lucide-react";

type ISubmit = (value: string) => Promise<string | null>;

const useNameForm = (
  initial: string,
  onClose: () => void,
  onSubmit: ISubmit,
) => {
  const [name, setName] = React.useState(initial);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submit = () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    void onSubmit(name.trim()).then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return { name, setName, error, busy, submit };
};

function DialogFrame({
  title,
  description,
  children,
  onClose,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent
        className="shell-dialog"
        initialFocus="[name='workspace-name']"
      >
        <header className="shell-dialog-head">
          <div>
            <DialogTitle className="shell-dialog-title">{title}</DialogTitle>
            <DialogDescription className="shell-dialog-description">
              {description}
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close dialog">
            <XIcon size={15} />
          </DialogClose>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function RenameWorkspaceDialog({
  initialName,
  onClose,
  onSubmit,
}: {
  initialName: string;
  onClose: () => void;
  onSubmit: ISubmit;
}) {
  const form = useNameForm(initialName, onClose, onSubmit);
  return (
    <DialogFrame
      title="Rename workspace"
      description="Give this workspace a clearer name for your team."
      onClose={onClose}
    >
      <Field name="workspace-name" invalid={Boolean(form.error)}>
        <FieldLabel>Workspace name</FieldLabel>
        <Input
          name="workspace-name"
          autoFocus
          value={form.name}
          onValueChange={value => form.setName(value)}
        />
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <DialogClose>Cancel</DialogClose>
        <Button
          data-variant="solid"
          disabled={form.busy || !form.name.trim()}
          onClick={form.submit}
        >
          {form.busy ? "Saving…" : "Save"}
        </Button>
      </div>
    </DialogFrame>
  );
}

export function DeleteWorkspaceDialog({
  name,
  onClose,
  onConfirm,
}: {
  name: string;
  onClose: () => void;
  onConfirm: () => Promise<string | null>;
}) {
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
  return (
    <DialogFrame
      title={`Delete ${name}?`}
      description="This removes the workspace and its desktop. This cannot be undone."
      onClose={onClose}
    >
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <DialogClose>Cancel</DialogClose>
        <Button disabled={busy} onClick={confirm}>
          {busy ? "Deleting…" : "Delete workspace"}
        </Button>
      </div>
    </DialogFrame>
  );
}
