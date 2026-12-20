import * as React from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { IProject, ISandboxSummary } from "@uikit/shell-api/contracts";
import { PlusIcon, TerminalIcon, XIcon } from "lucide-react";
import {
  defaultSandboxIds,
  sandboxStatusLabel,
  toggleSandboxId,
} from "../engine/sandboxes";
import type { ISetupThreadPurpose } from "../model/types";

export type ICreateThreadFormInput = {
  title: string;
  projectId: string | null;
  sandboxIds: string[];
};

type IProps = {
  open: boolean;
  onClose: () => void;
  projects: readonly IProject[];
  sandboxes: readonly ISandboxSummary[];
  initialProjectId?: string | null;
  purpose?: ISetupThreadPurpose | null;
  onSubmit: (input: ICreateThreadFormInput) => Promise<string | null>;
};

const useThreadForm = (
  sandboxes: readonly ISandboxSummary[],
  onClose: () => void,
  onSubmit: IProps["onSubmit"],
  initialProjectId?: string | null,
) => {
  const [title, setTitle] = React.useState("");
  const [projectId, setProjectId] = React.useState(initialProjectId ?? "none");
  const [sandboxIds, setSandboxIds] = React.useState<string[]>(() =>
    defaultSandboxIds(sandboxes),
  );
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submit = () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    setError("");
    void onSubmit({
      title: title.trim(),
      projectId: projectId === "none" ? null : projectId,
      sandboxIds,
    }).then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return {
    title,
    setTitle,
    projectId,
    setProjectId,
    sandboxIds,
    setSandboxIds,
    error,
    busy,
    submit,
  };
};

type IForm = ReturnType<typeof useThreadForm>;

function DialogHeader({ purpose }: { purpose?: ISetupThreadPurpose | null }) {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">New thread</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          {purpose === "invite"
            ? "Create a thread to share. After it’s created, you can invite people to it."
            : "Start a shared conversation and choose which workspaces Breezy can use in this thread."}
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close new thread">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function ProjectField({
  projects,
  form,
}: {
  projects: readonly IProject[];
  form: IForm;
}) {
  const items = [
    { value: "none", label: "Unfiled" },
    ...projects.map(project => ({ value: project.id, label: project.name })),
  ];
  return (
    <Field>
      <FieldLabel>Project</FieldLabel>
      <Select
        items={items}
        value={form.projectId}
        onValueChange={value => form.setProjectId(value ?? "none")}
      >
        <SelectTrigger aria-label="Project">
          <SelectValue placeholder="Unfiled" />
        </SelectTrigger>
        <SelectContent>
          {items.map(item => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function SandboxPicker({
  sandboxes,
  form,
}: {
  sandboxes: readonly ISandboxSummary[];
  form: IForm;
}) {
  return (
    <Field>
      <FieldLabel>Workspaces available to Breezy</FieldLabel>
      {sandboxes.length === 0 ? (
        <p className="shell-form-hint">No workspace is set up here yet.</p>
      ) : (
        <div className="shell-sandbox-picker">
          {sandboxes.map(sandbox => (
            <label className="shell-sandbox-option" key={sandbox.id}>
              <Checkbox
                checked={form.sandboxIds.includes(sandbox.id)}
                onCheckedChange={() =>
                  form.setSandboxIds(current =>
                    toggleSandboxId(current, sandbox.id),
                  )
                }
              />
              <span className="shell-sandbox-option-copy">
                <span className="shell-sandbox-option-name">
                  <TerminalIcon size={14} aria-hidden="true" />
                  <strong>{sandbox.name}</strong>
                  {sandbox.isDefault ? (
                    <span className="shell-pill">Default</span>
                  ) : null}
                </span>
                <span className="shell-sandbox-option-meta">
                  {sandboxStatusLabel(sandbox.status)}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
    </Field>
  );
}

function FormFields({
  projects,
  sandboxes,
  form,
}: {
  projects: readonly IProject[];
  sandboxes: readonly ISandboxSummary[];
  form: IForm;
}) {
  return (
    <>
      <Field data-invalid={Boolean(form.error) || undefined}>
        <FieldLabel>Thread name</FieldLabel>
        <Input
          name="new-thread-title"
          autoFocus
          value={form.title}
          onChange={event => form.setTitle(event.currentTarget.value)}
          placeholder="What should Breezy work on?"
        />
      </Field>
      <ProjectField projects={projects} form={form} />
      <SandboxPicker sandboxes={sandboxes} form={form} />
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <DialogClose>Cancel</DialogClose>
        <Button
          variant="default"
          disabled={form.busy || !form.title.trim()}
          onClick={form.submit}
        >
          <PlusIcon size={14} aria-hidden="true" />
          {form.busy ? "Creating…" : "Create thread"}
        </Button>
      </div>
    </>
  );
}

export function NewThreadDialog({
  open,
  onClose,
  projects,
  sandboxes,
  initialProjectId,
  purpose = null,
  onSubmit,
}: IProps) {
  const form = useThreadForm(sandboxes, onClose, onSubmit, initialProjectId);
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className="shell-dialog">
        <DialogHeader purpose={purpose} />
        <FormFields projects={projects} sandboxes={sandboxes} form={form} />
      </DialogContent>
    </Dialog>
  );
}
