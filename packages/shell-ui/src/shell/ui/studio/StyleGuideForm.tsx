import type * as React from "react";
import { Button } from "@ui-sdk/react/button";
import { DialogClose } from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import type { IProjectStyleGuide } from "@uikit/shell-api/contracts";
import { StyleGuidePresetPicker } from "./StyleGuidePresets";

const PLACEHOLDER = `# Design System
> Project-specific DESIGN.md style guide.

## 1. Visual Theme & Atmosphere
- Visual style:
- Color stance:

## 2. Color
- Primary:
- Secondary:
- Surface:
- Text:

## 3. Typography
- Families:
- Scale:

## 4. Spacing & Grid
- Spacing scale:

## 5. Components
- Buttons:
- Cards:

## 6. Motion & Interaction
- Transitions:

## 7. Voice & Brand
- Tone:

## 8. Anti-patterns
- Avoid:`;

export type IStyleGuideData = {
  guide: IProjectStyleGuide | null;
  setGuide: React.Dispatch<React.SetStateAction<IProjectStyleGuide | null>>;
  loaded: boolean;
  name: string;
  setName: React.Dispatch<React.SetStateAction<string>>;
  content: string;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  error: string;
  setError: React.Dispatch<React.SetStateAction<string>>;
};

export type IStyleGuideActions = {
  busy: boolean;
  save: () => void;
  clear: () => void;
};

function StyleGuidePresetField({
  onPick,
}: {
  onPick: (content: string) => void;
}) {
  return (
    <Field name="style-guide-preset">
      <FieldLabel>Design system preset</FieldLabel>
      <StyleGuidePresetPicker
        disabled={false}
        onPick={preset => onPick(preset.content)}
      />
      <span className="shell-field-hint">
        Pick a preset to prefill DESIGN.md (138 bundled systems). Edit it freely
        before saving.
      </span>
    </Field>
  );
}

export function StyleGuideFields({
  data,
  canEdit,
}: {
  data: IStyleGuideData;
  canEdit: boolean;
}) {
  return (
    <>
      {canEdit ? <StyleGuidePresetField onPick={data.setContent} /> : null}
      <Field name="style-guide-name">
        <FieldLabel>Name</FieldLabel>
        <Input
          name="style-guide-name"
          disabled={!canEdit}
          value={data.name}
          onValueChange={data.setName}
        />
      </Field>
      <Field name="style-guide-content">
        <FieldLabel>DESIGN.md</FieldLabel>
        <Textarea
          name="style-guide-content"
          className="shell-style-guide-content"
          disabled={!canEdit}
          rows={16}
          value={data.content}
          onValueChange={data.setContent}
          placeholder={PLACEHOLDER}
        />
      </Field>
      {data.error ? (
        <p className="shell-form-error" role="alert">
          {data.error}
        </p>
      ) : null}
    </>
  );
}

export function StyleGuideActions({
  data,
  actions,
  canEdit,
}: {
  data: IStyleGuideData;
  actions: IStyleGuideActions;
  canEdit: boolean;
}) {
  return (
    <div className="shell-modal-actions shell-style-guide-actions">
      {canEdit && data.guide ? (
        <Button disabled={actions.busy} onClick={actions.clear}>
          Clear
        </Button>
      ) : (
        <span />
      )}
      <div className="shell-skill-actions-right">
        <DialogClose>{canEdit ? "Cancel" : "Close"}</DialogClose>
        {canEdit ? (
          <Button
            data-variant="solid"
            disabled={actions.busy || !data.content.trim()}
            onClick={actions.save}
          >
            {actions.busy ? "Saving…" : "Save DESIGN.md"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
