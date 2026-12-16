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
import { Textarea } from "@ui-sdk/react/textarea";
import type { ISkill, ISkillInput } from "@uikit/shell-api/contracts";
import { Trash2Icon, XIcon } from "lucide-react";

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
  onDelete?: () => Promise<string | null>;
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
    <Field name="skill-instructions" invalid={Boolean(error)}>
      <FieldLabel>Instructions</FieldLabel>
      <Textarea
        name="skill-instructions"
        className="shell-skill-instructions"
        disabled={readOnly}
        value={form.instructions}
        onValueChange={value => form.setInstructions(value)}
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
      <Field name="skill-name" invalid={Boolean(error)}>
        <FieldLabel>Name</FieldLabel>
        <Input
          name="skill-name"
          autoFocus={!readOnly}
          disabled={readOnly}
          value={form.name}
          onValueChange={value => form.setName(value)}
          placeholder="Code review"
        />
      </Field>
      <Field name="skill-description" invalid={Boolean(error)}>
        <FieldLabel>Description</FieldLabel>
        <Textarea
          name="skill-description"
          disabled={readOnly}
          value={form.description}
          onValueChange={value => form.setDescription(value)}
          placeholder="When and how Astra should use this skill."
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
  onDelete: IProps["onDelete"] | undefined,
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
  const remove = () => {
    if (!onDelete) return;
    run(onDelete);
  };
  return { error, busy, confirmDelete, setConfirmDelete, submit, remove };
};

function SkillReadOnlyFooter({ skill }: { skill?: ISkill }) {
  return (
    <div className="shell-modal-actions shell-skill-actions">
      <span className="shell-skill-readonly-note">
        Built-in · {skill?.source ?? "AI Hero"} · MIT
      </span>
      <div className="shell-skill-actions-right">
        <DialogClose>Close</DialogClose>
      </div>
    </div>
  );
}

function SkillDeleteButton({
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
        onClick={actions.remove}
        aria-label={`Confirm delete ${skill.name}`}
      >
        {actions.busy ? "Deleting…" : "Confirm delete"}
      </Button>
    );
  }
  return (
    <Button
      onClick={() => actions.setConfirmDelete(true)}
      aria-label={`Delete ${skill.name}`}
    >
      <Trash2Icon size={14} aria-hidden="true" />
      Delete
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
      {skill ? <SkillDeleteButton skill={skill} actions={actions} /> : <span />}
      <div className="shell-skill-actions-right">
        <DialogClose>Cancel</DialogClose>
        <Button
          data-variant="solid"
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
  onDelete,
}: IProps) {
  const form = useSkillFields(skill);
  const actions = useSkillActions(onClose, onSave, onDelete, form.canSubmit);
  const title = readOnly
    ? "Built-in skill"
    : skill
      ? "Edit skill"
      : "New skill";
  const description = readOnly
    ? `${skill?.source ?? "AI Hero"} · available to every thread automatically.`
    : "Reusable instructions for Astra in this workspace.";
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent
        className="shell-dialog shell-skill-dialog"
        initialFocus="[name='skill-name']"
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
