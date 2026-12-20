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
import { Textarea } from "@/components/ui/textarea";
import type { ISkill, ISkillInput } from "@uikit/shell-api/contracts";
import { ArchiveIcon, XIcon } from "lucide-react";

const initialInput = (skill?: ISkill): ISkillInput => ({
  name: skill?.name ?? "",
  description: skill?.description ?? "",
  instructions: skill?.instructions ?? "",
});

type IProps = {
  skill?: ISkill;
  readOnly?: boolean;
  onClose: () => void;
  onSave: (input: ISkillInput) => Promise<string | null>;
  onArchive?: () => Promise<string | null>;
};

const useSkillFields = (skill: ISkill | undefined) => {
  const [input, setInput] = React.useState(() => initialInput(skill));
  const canSubmit =
    input.name.trim().length > 0 &&
    input.description.trim().length > 0 &&
    input.instructions.trim().length > 0;
  return {
    ...input,
    setName: (name: string) => setInput(current => ({ ...current, name })),
    setDescription: (description: string) =>
      setInput(current => ({ ...current, description })),
    setInstructions: (instructions: string) =>
      setInput(current => ({ ...current, instructions })),
    canSubmit,
    trimmed: {
      name: input.name.trim(),
      description: input.description.trim(),
      instructions: input.instructions.trim(),
    },
  };
};

function SkillInstructionField({
  form,
  error,
  readOnly,
}: {
  form: ReturnType<typeof useSkillFields>;
  error: string;
  readOnly: boolean;
}) {
  return (
    <Field data-invalid={Boolean(error) || undefined}>
      <FieldLabel>Instructions</FieldLabel>
      <Textarea
        name="skill-instructions"
        className="shell-skill-instructions"
        disabled={readOnly}
        value={form.instructions}
        onChange={event => form.setInstructions(event.currentTarget.value)}
        placeholder="Step-by-step guidance, checks, examples, or output format."
        rows={10}
      />
    </Field>
  );
}

function SkillEditorFields({
  form,
  error,
  readOnly,
}: {
  form: ReturnType<typeof useSkillFields>;
  error: string;
  readOnly: boolean;
}) {
  return (
    <>
      <Field data-invalid={Boolean(error) || undefined}>
        <FieldLabel>Name</FieldLabel>
        <Input
          name="skill-name"
          autoFocus={!readOnly}
          disabled={readOnly}
          value={form.name}
          onChange={event => form.setName(event.currentTarget.value)}
          placeholder="Code review"
        />
      </Field>
      <Field data-invalid={Boolean(error) || undefined}>
        <FieldLabel>Description</FieldLabel>
        <Textarea
          name="skill-description"
          disabled={readOnly}
          value={form.description}
          onChange={event => form.setDescription(event.currentTarget.value)}
          placeholder="When and how Breezy should use this skill."
          rows={2}
        />
      </Field>
      <SkillInstructionField form={form} error={error} readOnly={readOnly} />
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

const useSkillActions = (
  onClose: () => void,
  onSave: IProps["onSave"],
  onArchive: IProps["onArchive"] | undefined,
  canSubmit: boolean,
) => {
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const run = (action: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    void action().then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  const submit = (input: ISkillInput) => {
    if (!canSubmit) return;
    run(() => onSave(input));
  };
  const archive = () => {
    if (!onArchive) return;
    run(onArchive);
  };
  return { error, busy, confirmDelete, setConfirmDelete, submit, archive };
};

function SkillReadOnlyFooter({ skill }: { skill?: ISkill }) {
  return (
    <div className="shell-modal-actions shell-skill-actions">
      <span className="shell-skill-readonly-note">
        Built-in · {skill?.source ?? "AI Hero"}
        {skill?.source === "AI Hero" ? " · MIT" : ""}
      </span>
      <div className="shell-skill-actions-right">
        <DialogClose>Close</DialogClose>
      </div>
    </div>
  );
}

function SkillArchiveButton({
  skill,
  actions,
}: {
  skill: ISkill;
  actions: ReturnType<typeof useSkillActions>;
}) {
  if (actions.confirmDelete) {
    return (
      <Button
        disabled={actions.busy}
        onClick={actions.archive}
        aria-label={`Confirm archive ${skill.name}`}
      >
        <ArchiveIcon size={14} aria-hidden="true" />
        {actions.busy ? "Archiving…" : "Confirm archive"}
      </Button>
    );
  }
  return (
    <Button
      onClick={() => actions.setConfirmDelete(true)}
      aria-label={`Archive ${skill.name}`}
    >
      <ArchiveIcon size={14} aria-hidden="true" />
      Archive
    </Button>
  );
}

function SkillActions({
  skill,
  form,
  actions,
  readOnly,
}: {
  skill?: ISkill;
  form: ReturnType<typeof useSkillFields>;
  actions: ReturnType<typeof useSkillActions>;
  readOnly: boolean;
}) {
  if (readOnly) return <SkillReadOnlyFooter skill={skill} />;
  return (
    <div className="shell-modal-actions shell-skill-actions">
      {skill ? (
        <SkillArchiveButton skill={skill} actions={actions} />
      ) : (
        <span />
      )}
      <div className="shell-skill-actions-right">
        <DialogClose>Cancel</DialogClose>
        <Button
          variant="default"
          disabled={actions.busy || !form.canSubmit}
          onClick={() => actions.submit(form.trimmed)}
        >
          {actions.busy ? "Saving…" : "Save skill"}
        </Button>
      </div>
    </div>
  );
}

function SkillDialogHeader({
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
      <DialogClose aria-label="Close skill dialog">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

export function SkillDialog({
  skill,
  readOnly = false,
  onClose,
  onSave,
  onArchive,
}: IProps) {
  const form = useSkillFields(skill);
  const actions = useSkillActions(onClose, onSave, onArchive, form.canSubmit);
  const title = readOnly
    ? "Built-in skill"
    : skill
      ? "Edit skill"
      : "New skill";
  const description = readOnly
    ? `${skill?.source ?? "AI Hero"} · available to every thread automatically.`
    : "Reusable instructions for Breezy in this account.";
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-skill-dialog"
      >
        <SkillDialogHeader title={title} description={description} />
        <SkillEditorFields
          form={form}
          error={readOnly ? "" : actions.error}
          readOnly={readOnly}
        />
        <SkillActions
          skill={skill}
          form={form}
          actions={actions}
          readOnly={readOnly}
        />
      </DialogContent>
    </Dialog>
  );
}
