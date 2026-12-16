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
import { CheckIcon, CopyIcon, XIcon } from "lucide-react";
import type { IInviteSubmitResult } from "./use-shell-actions";

const useInviteState = (
  onSubmit: (email: string) => Promise<IInviteSubmitResult>,
) => {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [inviteUrl, setInviteUrl] = React.useState("");
  const submit = () => {
    if (!email.trim() || busy) return;
    setBusy(true);
    setError("");
    void onSubmit(email.trim()).then(result => {
      setBusy(false);
      if (result.error) setError(result.error);
      else setInviteUrl(result.inviteUrl ?? "");
    });
  };
  return { email, setEmail, error, busy, inviteUrl, submit };
};

type IInviteForm = ReturnType<typeof useInviteState>;

function InviteHeader({ success }: { success: boolean }) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">
          {success ? "Invite ready" : "Invite teammate"}
        </DialogTitle>
        <DialogDescription className="shell-dialog-description">
          {success
            ? "Share this link with your teammate. They'll sign in with Google to join this thread."
            : "They get access to this thread only. CoS, Library, and workspace settings stay private to you."}
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close invite">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function InviteSuccess({ inviteUrl }: { inviteUrl: string }) {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <>
      <Field name="invite-link">
        <FieldLabel>Invite link</FieldLabel>
        <Input
          value={inviteUrl}
          readOnly
          onFocus={event => event.currentTarget.select()}
        />
      </Field>
      <div className="shell-modal-actions">
        <Button onClick={() => void copy()}>
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        <DialogClose>Done</DialogClose>
      </div>
    </>
  );
}

function InviteFields({ form }: { form: IInviteForm }) {
  return (
    <>
      <Field name="invite-email" invalid={Boolean(form.error)}>
        <FieldLabel>Email address</FieldLabel>
        <Input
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
        <DialogClose>Cancel</DialogClose>
        <Button
          data-variant="solid"
          disabled={form.busy || !form.email.trim()}
          onClick={form.submit}
        >
          {form.busy ? "Creating…" : "Create invite"}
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
  onSubmit: (email: string) => Promise<IInviteSubmitResult>;
}) {
  const form = useInviteState(onSubmit);
  const success = Boolean(form.inviteUrl);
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
        initialFocus={success ? undefined : "[name='invite-email']"}
      >
        <InviteHeader success={success} />
        {success ? (
          <InviteSuccess inviteUrl={form.inviteUrl} />
        ) : (
          <InviteFields form={form} />
        )}
      </DialogContent>
    </Dialog>
  );
}
