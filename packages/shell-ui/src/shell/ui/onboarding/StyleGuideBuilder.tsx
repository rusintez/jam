import * as React from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  previewPalette,
  sampleAnnouncement,
  type IStyleGuideInputs,
} from "../../engine/onboarding-guide";

type IInputKey = keyof IStyleGuideInputs;

const textFields: Array<{
  key: IInputKey;
  label: string;
  placeholder: string;
}> = [
  { key: "companyName", label: "Company name", placeholder: "Acme" },
  { key: "audience", label: "Audience", placeholder: "Customers and partners" },
  {
    key: "voiceTraits",
    label: "Three voice traits",
    placeholder: "Plain, direct, warm",
  },
  {
    key: "avoidWords",
    label: "Words to use or avoid",
    placeholder: "Avoid leverage, unlock, synergy",
  },
  {
    key: "example",
    label: "Example of good writing",
    placeholder: "Paste a short example (optional)",
  },
  { key: "font", label: "Typography", placeholder: "Geist Sans, 16px base" },
  { key: "spacing", label: "Spacing scale", placeholder: "4 / 8 / 16 / 24" },
  {
    key: "components",
    label: "Component rules",
    placeholder: "8px radius, solid primary buttons",
  },
];

const colorFields: Array<{
  key: IInputKey;
  label: string;
  placeholder: string;
}> = [
  { key: "primary", label: "Primary", placeholder: "#6d5efc" },
  { key: "secondary", label: "Secondary", placeholder: "#111827" },
  { key: "surface", label: "Surface", placeholder: "#f8fafc" },
  { key: "text", label: "Text", placeholder: "#0f172a" },
];

function BuilderField({
  field,
  value,
  onChange,
}: {
  field: { key: IInputKey; label: string; placeholder: string };
  value: string;
  onChange: (key: IInputKey, value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel>{field.label}</FieldLabel>
      <Input
        name={`style-guide-${field.key}`}
        value={value}
        placeholder={field.placeholder}
        onChange={event => onChange(field.key, event.currentTarget.value)}
      />
    </Field>
  );
}

export function StyleGuideBuilderFields({
  inputs,
  onChange,
}: {
  inputs: IStyleGuideInputs;
  onChange: (key: IInputKey, value: string) => void;
}) {
  return (
    <div className="shell-onboarding-builder">
      {textFields.map(field => (
        <BuilderField
          key={field.key}
          field={field}
          value={inputs[field.key]}
          onChange={onChange}
        />
      ))}
      <div className="shell-onboarding-color-grid">
        {colorFields.map(field => (
          <BuilderField
            key={field.key}
            field={field}
            value={inputs[field.key]}
            onChange={onChange}
          />
        ))}
      </div>
    </div>
  );
}

export function StyleGuidePreview({
  inputs,
  workspaceName,
}: {
  inputs: IStyleGuideInputs;
  workspaceName: string;
}) {
  const palette = previewPalette(inputs);
  return (
    <aside
      className="shell-onboarding-brand-card"
      aria-label="Brand preview"
      style={{
        background: palette.surface,
        color: palette.text,
        borderColor: palette.primary,
      }}
    >
      <span
        className="shell-onboarding-brand-name"
        style={{ color: palette.primary }}
      >
        {inputs.companyName.trim() || workspaceName}
      </span>
      <h4>{sampleAnnouncement(inputs)}</h4>
      <p>{inputs.voiceTraits.trim() || "Your voice traits appear here."}</p>
      <div className="shell-onboarding-swatches" aria-hidden="true">
        <span style={{ background: palette.primary }} />
        <span style={{ background: palette.secondary }} />
        <span style={{ background: palette.text }} />
      </div>
      <small>
        {inputs.font.trim() || "System typography"} ·{" "}
        {inputs.spacing.trim() || "Comfortable spacing"}
      </small>
    </aside>
  );
}
