import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PlusIcon, XIcon } from "lucide-react";

type IAccountForm = {
  name: string;
  setName: (value: string) => void;
  error: string;
  busy: boolean;
  submit: () => void;
};

const useAccountForm = (
  onClose: () => void,
  onSubmit: (name: string) => Promise<string | null>,
): IAccountForm => {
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
  return {
    name,
    setName: (value: string) => {
      setName(value);
      setError("");
    },
    error,
    busy,
    submit,
  };
};

function AccountDialogHeader() {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">New account</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          Creates an account with its own default workspace and Chief of Staff
          thread. Your team can be invited to threads here.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close new account">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function AccountFormFields({ form }: { form: IAccountForm }) {
  return (
    <>
      <Field data-invalid={Boolean(form.error) || undefined}>
        <FieldLabel>Account name</FieldLabel>
        <Input
          name="new-account-name"
          autoFocus
          value={form.name}
          onChange={event => form.setName(event.currentTarget.value)}
          placeholder="e.g. Acme Production"
        />
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <span />
        <div className="shell-skill-actions-right">
          <DialogClose>Cancel</DialogClose>
          <Button
            variant="default"
            disabled={form.busy || !form.name.trim()}
            onClick={form.submit}
          >
            <PlusIcon size={14} aria-hidden="true" />
            {form.busy ? "Creating…" : "Create account"}
          </Button>
        </div>
      </div>
    </>
  );
}

export function NewAccountDialog({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (name: string) => Promise<string | null>;
}) {
  const form = useAccountForm(onClose, onSubmit);
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
        <AccountDialogHeader />
        <AccountFormFields form={form} />
      </DialogContent>
    </Dialog>
  );
}
