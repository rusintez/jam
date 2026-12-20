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
import type { IProjectColor, IProjectGlyph } from "@uikit/shell-api/contracts";
import { ArchiveIcon, XIcon } from "lucide-react";
import {
  DEFAULT_PROJECT_COLOR,
  DEFAULT_PROJECT_GLYPH,
  PROJECT_COLOR_OPTIONS,
  PROJECT_GLYPH_OPTIONS,
  projectColorValue,
} from "../../engine/project-appearance";

export type IProjectDraft = {
  name: string;
  glyph: IProjectGlyph;
  color: IProjectColor;
};

type IProjectSubmit = (input: IProjectDraft) => Promise<string | null>;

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

type IProjectForm = {
  name: string;
  setName: (value: string) => void;
  glyph: IProjectGlyph;
  setGlyph: (value: IProjectGlyph) => void;
  color: IProjectColor;
  setColor: (value: IProjectColor) => void;
  error: string;
  busy: boolean;
  submit: () => void;
};

const useProjectForm = (
  initial: IProjectDraft,
  onClose: () => void,
  onSubmit: IProjectSubmit,
): IProjectForm => {
  const [name, setNameState] = React.useState(initial.name);
  const [glyph, setGlyphState] = React.useState(initial.glyph);
  const [color, setColorState] = React.useState(initial.color);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const edit =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setError("");
    };
  const submit = () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    void onSubmit({ name: name.trim(), glyph, color }).then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return {
    name,
    setName: edit(setNameState),
    glyph,
    setGlyph: edit(setGlyphState),
    color,
    setColor: edit(setColorState),
    error,
    busy,
    submit,
  };
};

function ProjectGlyphPicker({
  value,
  onChange,
}: {
  value: IProjectGlyph;
  onChange: (value: IProjectGlyph) => void;
}) {
  return (
    <div className="shell-project-glyph-grid">
      {PROJECT_GLYPH_OPTIONS.map(option => {
        const Icon = option.icon;
        const selected = option.id === value;
        return (
          <Button
            key={option.id}
            type="button"
            variant={selected ? "secondary" : "ghost"}
            size="icon-sm"
            className={
              selected
                ? "ring-2 ring-ring ring-offset-2 ring-offset-background"
                : "text-muted-foreground"
            }
            aria-label={option.label}
            aria-pressed={selected}
            title={option.label}
            onClick={() => onChange(option.id)}
          >
            <Icon className="size-4" />
          </Button>
        );
      })}
    </div>
  );
}

function ProjectColorPicker({
  value,
  onChange,
}: {
  value: IProjectColor;
  onChange: (value: IProjectColor) => void;
}) {
  return (
    <div className="shell-project-color-row">
      {PROJECT_COLOR_OPTIONS.map(option => {
        const selected = option.id === value;
        return (
          <Button
            key={option.id}
            type="button"
            variant="ghost"
            size="icon-sm"
            className={`rounded-full p-0 ${
              selected
                ? "ring-2 ring-ring ring-offset-2 ring-offset-background"
                : ""
            }`}
            aria-label={option.label}
            aria-pressed={selected}
            title={option.label}
            onClick={() => onChange(option.id)}
          >
            <span
              className="size-4 rounded-full"
              style={{ backgroundColor: projectColorValue(option.id) }}
            />
          </Button>
        );
      })}
    </div>
  );
}

function ProjectForm({
  form,
  label,
  placeholder,
  idleLabel,
  busyLabel,
}: {
  form: IProjectForm;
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
      <Field>
        <FieldLabel>Icon</FieldLabel>
        <ProjectGlyphPicker value={form.glyph} onChange={form.setGlyph} />
      </Field>
      <Field>
        <FieldLabel>Color</FieldLabel>
        <ProjectColorPicker value={form.color} onChange={form.setColor} />
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <ProjectFormActions
        form={form}
        idleLabel={idleLabel}
        busyLabel={busyLabel}
      />
    </>
  );
}

function ProjectFormActions({
  form,
  idleLabel,
  busyLabel,
}: {
  form: IProjectForm;
  idleLabel: string;
  busyLabel: string;
}) {
  return (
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
  );
}

export function NewProjectDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: IProjectSubmit;
}) {
  const form = useProjectForm(
    { name: "", glyph: DEFAULT_PROJECT_GLYPH, color: DEFAULT_PROJECT_COLOR },
    onClose,
    onSubmit,
  );
  return (
    <ProjectDialogFrame
      title="New project"
      description="Group related threads under a project. Choose an icon and color for your sidebar."
      onClose={onClose}
    >
      <ProjectForm
        form={form}
        label="Project name"
        placeholder="e.g. Website launch"
        idleLabel="Create project"
        busyLabel="Creating…"
      />
    </ProjectDialogFrame>
  );
}

export function EditProjectDialog({
  initial,
  onClose,
  onSubmit,
}: {
  initial: IProjectDraft;
  onClose: () => void;
  onSubmit: IProjectSubmit;
}) {
  const form = useProjectForm(initial, onClose, onSubmit);
  return (
    <ProjectDialogFrame
      title="Edit project"
      description="Update the project name, icon, and color."
      onClose={onClose}
    >
      <ProjectForm
        form={form}
        label="Project name"
        placeholder="Project name"
        idleLabel="Save"
        busyLabel="Saving…"
      />
    </ProjectDialogFrame>
  );
}

export function ArchiveProjectDialog({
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
      title={`Archive ${name}?`}
      description="The project and its threads will be hidden from active views. They will be available in the archive later."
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
          <ArchiveIcon size={14} aria-hidden="true" />
          {busy ? "Archiving…" : "Archive project"}
        </Button>
      </div>
    </ProjectDialogFrame>
  );
}
