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
  onClose: () => void;
  onSave: (input: ISkillInput) => Promise<string | null>;
  onDelete?: () => Promise<string | null>;
};

function SkillEditorFields({
  form,
  error,
}: {
  form: ReturnType<typeof useSkillFields>;
  error: string;
}) {
  return (
    <>
      <Field name="skill-name" invalid={Boolean(error)}>
        <FieldLabel>Name</FieldLabel>
        <Input
          name="skill-name"
          autoFocus
          value={form.name}
          onValueChange={value => form.setName(value)}
          placeholder="Code review"
        />
      </Field>
      <Field name="skill-description" invalid={Boolean(error)}>
        <FieldLabel>Description</FieldLabel>
        <Textarea
          name="skill-description"
          value={form.description}
          onValueChange={value => form.setDescription(value)}
          placeholder="When and how Astra should use this skill."
          rows={2}
        />
      </Field>
      <Field name="skill-instructions" invalid={Boolean(error)}>
        <FieldLabel>Instructions</FieldLabel>
        <Textarea
          name="skill-instructions"
          className="shell-skill-instructions"
          value={form.instructions}
          onValueChange={value => form.setInstructions(value)}
          placeholder="Step-by-step guidance, checks, examples, or output format."
          rows={10}
        />
      </Field>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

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

function SkillActions({
  skill,
  form,
  actions,
}: {
  skill?: ISkill;
  form: ReturnType<typeof useSkillFields>;
  actions: ReturnType<typeof useSkillActions>;
}) {
  return (
    <div className="shell-modal-actions shell-skill-actions">
      {skill && actions.remove ? (
        actions.confirmDelete ? (
          <Button
            disabled={actions.busy}
            onClick={actions.remove}
            aria-label={`Confirm delete ${skill.name}`}
          >
            {actions.busy ? "Deleting…" : "Confirm delete"}
          </Button>
        ) : (
          <Button
            onClick={() => actions.setConfirmDelete(true)}
            aria-label={`Delete ${skill.name}`}
          >
            <Trash2Icon size={14} aria-hidden="true" />
            Delete
          </Button>
        )
      ) : (
        <span />
      )}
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

export function SkillDialog({ skill, onClose, onSave, onDelete }: IProps) {
  const form = useSkillFields(skill);
  const actions = useSkillActions(onClose, onSave, onDelete, form.canSubmit);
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
        <header className="shell-dialog-head">
          <div>
            <DialogTitle className="shell-dialog-title">
              {skill ? "Edit skill" : "New skill"}
            </DialogTitle>
            <DialogDescription className="shell-dialog-description">
              Reusable instructions for Astra in this workspace.
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close skill dialog">
            <XIcon size={15} />
          </DialogClose>
        </header>
        <SkillEditorFields form={form} error={actions.error} />
        <SkillActions skill={skill} form={form} actions={actions} />
      </DialogContent>
    </Dialog>
  );
}
