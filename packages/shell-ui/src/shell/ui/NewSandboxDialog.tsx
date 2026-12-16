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
import { PlusIcon, XIcon } from "lucide-react";

type IProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (name: string) => Promise<string | null>;
  title?: string;
  description?: string;
};

const useSandboxForm = (onClose: () => void, onSubmit: IProps["onSubmit"]) => {
  const [name, setName] = React.useState("");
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

function SandboxDialogHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">{title}</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          {description}
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close new workspace">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function SandboxFormBody({
  form,
}: {
  form: ReturnType<typeof useSandboxForm>;
}) {
  return (
    <>
      <Field name="new-sandbox-name" invalid={Boolean(form.error)}>
        <FieldLabel>Workspace name</FieldLabel>
        <Input
          name="new-sandbox-name"
          autoFocus
          value={form.name}
          onValueChange={value => form.setName(value)}
          placeholder="Research workspace"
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
          <PlusIcon size={14} aria-hidden="true" />
          {form.busy ? "Creating…" : "Create workspace"}
        </Button>
      </div>
    </>
  );
}

export function NewSandboxDialog({
  open,
  onClose,
  onSubmit,
  title = "New workspace",
  description = "Add a workspace for your team. It starts idle and wakes when Astra uses it.",
}: IProps) {
  const form = useSandboxForm(onClose, onSubmit);
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent
        className="shell-dialog"
        initialFocus="[name='new-sandbox-name']"
      >
        <SandboxDialogHeader title={title} description={description} />
        <SandboxFormBody form={form} />
      </DialogContent>
    </Dialog>
  );
}
