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

const useInviteState = (
  onClose: () => void,
  onSubmit: (email: string) => Promise<string | null>,
) => {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submit = () => {
    if (!email.trim() || busy) return Promise.resolve();
    setBusy(true);
    setError("");
    return onSubmit(email.trim()).then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return { email, setEmail, error, busy, submit };
};

type IInviteForm = ReturnType<typeof useInviteState>;

function InviteHeader() {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">
          Invite teammate
        </DialogTitle>
        <DialogDescription className="shell-dialog-description">
          They get access to this thread only. CoS, Library, and workspace
          settings stay private to you.
        </DialogDescription>
      </div>
      <DialogClose className="shell-icon-button" aria-label="Close invite">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function InviteFields({ form }: { form: IInviteForm }) {
  return (
    <>
      <Field
        name="invite-email"
        invalid={Boolean(form.error)}
        className="shell-field"
      >
        <FieldLabel className="shell-field-label">Email address</FieldLabel>
        <Input
          className="shell-input"
          type="email"
          autoFocus
          value={form.email}
          onValueChange={value => form.setEmail(value)}
          placeholder="teammate@company.com"
        />
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <DialogClose className="shell-button shell-button--ghost">
          Cancel
        </DialogClose>
        <Button
          className="shell-button shell-button--primary"
          disabled={form.busy || !form.email.trim()}
          onClick={form.submit}
        >
          {form.busy ? "Sending…" : "Send invite"}
        </Button>
      </div>
    </>
  );
}

export function InviteDialog({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (email: string) => Promise<string | null>;
}) {
  const form = useInviteState(onClose, onSubmit);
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
        initialFocus="[name='invite-email']"
      >
        <InviteHeader />
        <InviteFields form={form} />
      </DialogContent>
    </Dialog>
  );
}
