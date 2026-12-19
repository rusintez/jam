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
import { XIcon } from "lucide-react";

type INameSubmit = (name: string) => Promise<string | null>;

function ProjectDialogFrame({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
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
        <header className="shell-dialog-head">
          <div>
            <DialogTitle className="shell-dialog-title">{title}</DialogTitle>
            <DialogDescription className="shell-dialog-description">
              {description}
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close project dialog">
            <XIcon size={15} />
          </DialogClose>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}

type IProjectNameForm = {
  name: string;
  setName: (value: string) => void;
  error: string;
  busy: boolean;
  submit: () => void;
};

const useNameForm = (
  initial: string,
  onClose: () => void,
  onSubmit: INameSubmit,
): IProjectNameForm => {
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

function ProjectNameForm({
  form,
  label,
  placeholder,
  idleLabel,
  busyLabel,
}: {
  form: IProjectNameForm;
  label: string;
  placeholder: string;
  idleLabel: string;
  busyLabel: string;
}) {
  return (
    <>
      <Field data-invalid={Boolean(form.error) || undefined}>
        <FieldLabel>{label}</FieldLabel>
        <Input
          name="project-name"
          autoFocus
          value={form.name}
          onChange={event => form.setName(event.currentTarget.value)}
          placeholder={placeholder}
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
          variant="default"
          disabled={form.busy || !form.name.trim()}
          onClick={form.submit}
        >
          {form.busy ? busyLabel : idleLabel}
        </Button>
      </div>
    </>
  );
}

export function NewProjectDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: INameSubmit;
}) {
  const form = useNameForm("", onClose, onSubmit);
  return (
    <ProjectDialogFrame
      title="New project"
      description="Group related threads under a project. You can move or rename it later."
      onClose={onClose}
    >
      <ProjectNameForm
        form={form}
        label="Project name"
        placeholder="e.g. Website launch"
        idleLabel="Create project"
        busyLabel="Creating…"
      />
    </ProjectDialogFrame>
  );
}

export function RenameProjectDialog({
  initialName,
  onClose,
  onSubmit,
}: {
  initialName: string;
  onClose: () => void;
  onSubmit: INameSubmit;
}) {
  const form = useNameForm(initialName, onClose, onSubmit);
  return (
    <ProjectDialogFrame
      title="Rename project"
      description="Give this project a clearer name for your team."
      onClose={onClose}
    >
      <ProjectNameForm
        form={form}
        label="Project name"
        placeholder="Project name"
        idleLabel="Save"
        busyLabel="Saving…"
      />
    </ProjectDialogFrame>
  );
}

export function DeleteProjectDialog({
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
    <ProjectDialogFrame
      title={`Delete ${name}?`}
      description="Threads in this project move to the top-level thread list. The project itself is removed and this cannot be undone."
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
          {busy ? "Deleting…" : "Delete project"}
        </Button>
      </div>
    </ProjectDialogFrame>
  );
}
