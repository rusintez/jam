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
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { XIcon } from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";

type ShellApi = TypesOf<typeof shell>["api"];

export const useThreadRename = (
  thread: IThreadSummary,
  transport: IShellTransport,
  api: ShellApi,
) => {
  const [name, setName] = React.useState(thread.title);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const change = (value: string) => {
    setName(value);
    setError("");
  };
  const save = async (): Promise<boolean> => {
    const title = name.trim();
    if (!title || busy) return false;
    if (!transport.updateThread) {
      setError("Renaming threads is unavailable");
      return false;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await transport.updateThread(thread.id, { title });
      api.applyAccountEvent({ type: "thread.updated", thread: updated });
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not rename thread",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { name, change, busy, error, save };
};

function ThreadNameField({
  form,
  label = "Thread name",
  autoFocus = false,
  onEnter,
}: {
  form: ReturnType<typeof useThreadRename>;
  label?: string;
  autoFocus?: boolean;
  onEnter?: () => void;
}) {
  return (
    <Field data-invalid={Boolean(form.error) || undefined}>
      <FieldLabel>{label}</FieldLabel>
      <Input
        name="thread-name"
        autoFocus={autoFocus}
        value={form.name}
        maxLength={200}
        onChange={event => form.change(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          onEnter?.();
        }}
      />
    </Field>
  );
}

export function ThreadRenameSection({
  thread,
  transport,
  api,
}: {
  thread: IThreadSummary;
  transport: IShellTransport;
  api: ShellApi;
}) {
  const form = useThreadRename(thread, transport, api);
  const unchanged = form.name.trim() === thread.title;
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Thread name</h2>
        <span>Shown in the sidebar, breadcrumbs, and notifications.</span>
      </div>
      <form
        className="shell-settings-form"
        onSubmit={event => {
          event.preventDefault();
          void form.save();
        }}
      >
        <ThreadNameField form={form} label="Name" />
        <Button
          type="submit"
          disabled={form.busy || !form.name.trim() || unchanged}
        >
          {form.busy ? "Saving…" : "Save"}
        </Button>
      </form>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
    </section>
  );
}

function RenameDialogFooter({
  form,
  unchanged,
  submit,
}: {
  form: ReturnType<typeof useThreadRename>;
  unchanged: boolean;
  submit: () => Promise<void>;
}) {
  return (
    <>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <DialogClose>Cancel</DialogClose>
        <Button
          disabled={form.busy || !form.name.trim() || unchanged}
          onClick={() => void submit()}
        >
          {form.busy ? "Saving…" : "Save"}
        </Button>
      </div>
    </>
  );
}

export function RenameThreadDialog({
  thread,
  transport,
  api,
  onClose,
}: {
  thread: IThreadSummary;
  transport: IShellTransport;
  api: ShellApi;
  onClose: () => void;
}) {
  const form = useThreadRename(thread, transport, api);
  const unchanged = form.name.trim() === thread.title;
  const submit = async () => {
    if (await form.save()) onClose();
  };
  return (
    <Dialog open onOpenChange={next => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
        <header className="shell-dialog-head">
          <div>
            <DialogTitle className="shell-dialog-title">
              Rename thread
            </DialogTitle>
            <DialogDescription className="shell-dialog-description">
              Choose a clear name for this thread.
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close thread dialog">
            <XIcon size={15} />
          </DialogClose>
        </header>
        <ThreadNameField form={form} autoFocus onEnter={() => void submit()} />
        <RenameDialogFooter form={form} unchanged={unchanged} submit={submit} />
      </DialogContent>
    </Dialog>
  );
}
