import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  IOnboarding,
  IOnboardingStep,
  IWorkspaceStyleGuide,
} from "@uikit/shell-api/contracts";
import {
  buildStyleGuideMarkdown,
  emptyStyleGuideInputs,
  guidePreviewInputs,
  type IStyleGuideInputs,
} from "../../engine/onboarding-guide";
import { authStatusOf } from "../../transport/http";
import { StyleGuidePresetPicker } from "../style-guide/StyleGuidePresets";
import { StyleGuideUrlForm } from "../style-guide/StyleGuideUrlForm";
import { MarkdownText } from "../../thread/markdown";
import { useOnboarding } from "./OnboardingProvider";
import {
  StyleGuideBuilderFields,
  StyleGuidePreview,
} from "./StyleGuideBuilder";

type IGuideMode = "choices" | "build" | "preset" | "edit";

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const applyBuiltGuide = (
  form: IGuideFields,
  result: { name: string; content: string },
) => {
  form.setName(result.name);
  form.setContent(result.content);
  form.setError("");
  form.setMode("edit");
};

function GuideUrlIntro({
  workspaceId,
  form,
  onLater,
}: {
  workspaceId: string;
  form: IGuideFields;
  onLater: () => void;
}) {
  const { transport } = useOnboarding();
  return (
    <div className="shell-onboarding-guide-source">
      <StyleGuideUrlForm
        workspaceId={workspaceId}
        transport={transport}
        title="What’s your company website?"
        hint="I’ll draft a brand guide and components for Studio. You can review everything before publishing."
        buttonLabel="Draft my guide"
        onBuilt={result => applyBuiltGuide(form, result)}
      />
      <div className="shell-onboarding-fallback">
        <p className="shell-field-hint">
          Website not available or no public site?
        </p>
        <div className="shell-onboarding-choices">
          <Button onClick={() => form.setMode("build")}>Build manually</Button>
          <Button onClick={() => form.setMode("preset")}>Use a preset</Button>
          <Button onClick={() => form.setMode("edit")}>Paste a guide</Button>
          <Button variant="ghost" onClick={onLater}>
            Later
          </Button>
        </div>
      </div>
    </div>
  );
}

function GuideUrlDetails({
  workspaceId,
  form,
}: {
  workspaceId: string;
  form: IGuideFields;
}) {
  const { transport } = useOnboarding();
  return (
    <details className="shell-style-guide-url-details">
      <summary>Rebuild from website URL</summary>
      <StyleGuideUrlForm
        workspaceId={workspaceId}
        transport={transport}
        title="Replace with a guide built from your website"
        hint="This replaces the draft below with a fresh brand guide and component library. Review before publishing."
        buttonLabel="Rebuild from website"
        onBuilt={result => {
          form.setName(result.name);
          form.setContent(result.content);
          form.setError("");
        }}
      />
    </details>
  );
}

function GuideEditorFields({
  name,
  setName,
  content,
  setContent,
}: {
  name: string;
  setName: (value: string) => void;
  setContent: (value: string) => void;
  content: string;
}) {
  return (
    <>
      <Field>
        <FieldLabel>Guide name</FieldLabel>
        <Input
          name="company-guide-name"
          value={name}
          onChange={event => setName(event.currentTarget.value)}
        />
      </Field>
      <Field>
        <FieldLabel>DESIGN.md</FieldLabel>
        <Textarea
          name="company-guide-content"
          className="shell-style-guide-content"
          rows={14}
          value={content}
          onChange={event => setContent(event.currentTarget.value)}
        />
      </Field>
    </>
  );
}

function PublishConfirm({
  workspaceName,
  busy,
  onCancel,
  onConfirm,
}: {
  workspaceName: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="shell-onboarding-confirm"
      role="region"
      aria-label="Publish confirmation"
    >
      <strong>Publish to {workspaceName}?</strong>
      <p>
        Collaborators in applicable threads can see this guide and its output.
        Do not include confidential notes in it.
      </p>
      <div className="shell-onboarding-actions">
        <Button disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="default" disabled={busy} onClick={onConfirm}>
          {busy ? "Publishing…" : `Publish to ${workspaceName}`}
        </Button>
      </div>
    </div>
  );
}

const useGuideFields = (record: IOnboarding, workspaceName: string) => {
  const [existing, setExisting] = React.useState<IWorkspaceStyleGuide | null>(
    null,
  );
  const [loaded, setLoaded] = React.useState(false);
  const [mode, setMode] = React.useState<IGuideMode>(() =>
    record.draft.styleGuide?.content ? "edit" : "choices",
  );
  const [name, setName] = React.useState(
    () => record.draft.styleGuide?.name ?? "DESIGN.md",
  );
  const [content, setContent] = React.useState(
    () => record.draft.styleGuide?.content ?? "",
  );
  const [inputs, setInputs] = React.useState<IStyleGuideInputs>(() =>
    emptyStyleGuideInputs(workspaceName),
  );
  const [error, setError] = React.useState("");
  const updateInput = (key: keyof IStyleGuideInputs, value: string) =>
    setInputs(current => ({ ...current, [key]: value }));
  const useGenerated = () => {
    setName("DESIGN.md");
    setContent(buildStyleGuideMarkdown(inputs));
    setMode("edit");
  };
  const pickPreset = (preset: { content: string }) => {
    setName("DESIGN.md");
    setContent(preset.content);
    setMode("edit");
  };
  return {
    existing,
    setExisting,
    loaded,
    setLoaded,
    mode,
    setMode,
    name,
    setName,
    content,
    setContent,
    inputs,
    updateInput,
    useGenerated,
    pickPreset,
    error,
    setError,
  };
};

type IGuideFields = ReturnType<typeof useGuideFields>;

const useGuideLoad = (
  workspaceId: string,
  form: IGuideFields,
  initialLoaded: boolean,
) => {
  const { transport } = useOnboarding();
  const hasDraft = React.useRef(Boolean(form.content));
  const { setContent, setError, setExisting, setLoaded, setMode, setName } =
    form;
  React.useEffect(() => {
    let alive = true;
    if (initialLoaded || !transport.getWorkspaceStyleGuide) return;
    void transport
      .getWorkspaceStyleGuide(workspaceId)
      .then(result => {
        if (!alive) return;
        setExisting(result.styleGuide);
        if (result.styleGuide && !hasDraft.current) {
          setName(result.styleGuide.name);
          setContent(result.styleGuide.content);
          setMode("edit");
        }
        setLoaded(true);
      })
      .catch(cause => {
        if (!alive) return;
        setError(errorText(cause, "Could not load the company guide"));
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [
    initialLoaded,
    setContent,
    setError,
    setExisting,
    setLoaded,
    setMode,
    setName,
    transport,
    workspaceId,
  ]);
};

const reloadLatestGuide = async (
  transport: ReturnType<typeof useOnboarding>["transport"],
  workspaceId: string,
  form: IGuideFields,
) => {
  if (!transport.getWorkspaceStyleGuide) return;
  const latest = await transport
    .getWorkspaceStyleGuide(workspaceId)
    .catch(() => null);
  if (!latest?.styleGuide) return;
  form.setExisting(latest.styleGuide);
  form.setName(latest.styleGuide.name);
  form.setContent(latest.styleGuide.content);
};

const useGuidePublish = (workspaceId: string, form: IGuideFields) => {
  const { transport, busy } = useOnboarding();
  const [confirming, setConfirming] = React.useState(false);
  const [published, setPublished] = React.useState(false);
  const publish = async () => {
    if (!form.content.trim() || busy || !transport.setWorkspaceStyleGuide)
      return;
    form.setError("");
    try {
      const result = await transport.setWorkspaceStyleGuide(workspaceId, {
        name: form.name.trim() || "DESIGN.md",
        content: form.content.trim(),
        revision: form.existing?.revision,
      });
      form.setExisting(result.styleGuide);
      setConfirming(false);
      setPublished(true);
    } catch (cause) {
      setConfirming(false);
      if (authStatusOf(cause) === 409) {
        await reloadLatestGuide(transport, workspaceId, form);
        form.setError(
          "The company guide changed elsewhere. Loaded the newer version; review and publish again.",
        );
        return;
      }
      form.setError(errorText(cause, "Could not publish the company guide"));
    }
  };
  return { confirming, setConfirming, published, publish };
};

const styleDraftOf = (form: IGuideFields) => ({
  name: form.name.trim() || "DESIGN.md",
  content: form.content.trim(),
});

const useGuideAdvance = (next: IOnboardingStep, record: IOnboarding) => {
  const { save, busy } = useOnboarding();
  const [draftSaved, setDraftSaved] = React.useState(false);
  const continueSetup = async (form: IGuideFields, clearDraft: boolean) => {
    const draft = clearDraft
      ? { ...record.draft, styleGuide: undefined }
      : form.content.trim()
        ? { ...record.draft, styleGuide: styleDraftOf(form) }
        : record.draft;
    return save({ step: next, status: "in_progress", draft });
  };
  const saveDraft = async (form: IGuideFields) => {
    if (!form.content.trim() || busy) return;
    form.setError("");
    const ok = await save({
      step: "style",
      status: "in_progress",
      draft: { ...record.draft, styleGuide: styleDraftOf(form) },
    });
    if (ok) setDraftSaved(true);
  };
  return { draftSaved, saveDraft, continueSetup };
};

function GuidePreviewPane({
  inputs,
  workspaceName,
  content,
}: {
  inputs: IStyleGuideInputs;
  workspaceName: string;
  content: string;
}) {
  return (
    <div className="shell-onboarding-preview-grid">
      <StyleGuidePreview
        inputs={guidePreviewInputs(content, inputs)}
        workspaceName={workspaceName}
      />
      {content.trim() ? (
        <div className="shell-onboarding-markdown-preview">
          <MarkdownText markdown={content} />
        </div>
      ) : null}
    </div>
  );
}

function GuideButtons({
  form,
  busy,
  workspaceName,
  onLater,
  onContinue,
  onPublish,
  onSaveDraft,
  draftSaved,
}: {
  form: IGuideFields;
  busy: boolean;
  workspaceName: string;
  onLater: () => void;
  onContinue: () => void;
  onPublish: () => void;
  onSaveDraft: () => void;
  draftSaved: boolean;
}) {
  const empty = !form.content.trim();
  return (
    <div className="shell-onboarding-actions">
      <Button disabled={busy} onClick={onLater}>
        Later
      </Button>
      <Button disabled={busy || empty} onClick={onSaveDraft}>
        {draftSaved ? "Draft saved" : "Save private draft"}
      </Button>
      {form.existing ? (
        <Button disabled={busy} onClick={onContinue}>
          Keep current guide
        </Button>
      ) : null}
      <Button variant="default" disabled={busy || empty} onClick={onPublish}>
        Publish to {workspaceName}
      </Button>
    </div>
  );
}

function EditFields({
  form,
  workspaceName,
}: {
  form: IGuideFields;
  workspaceName: string;
}) {
  const [initiallyEmpty] = React.useState(!form.content);
  return (
    <>
      <details open={initiallyEmpty} className="setup-edit">
        <summary>Edit the guide</summary>
        <GuideEditorFields
          name={form.name}
          setName={form.setName}
          content={form.content}
          setContent={form.setContent}
        />
      </details>
      <GuidePreviewPane
        inputs={form.inputs}
        workspaceName={workspaceName}
        content={form.content}
      />
    </>
  );
}

function EditMode({
  form,
  publish,
  advance,
  workspaceName,
  workspaceId,
  busy,
  onLater,
}: {
  form: IGuideFields;
  publish: ReturnType<typeof useGuidePublish>;
  advance: ReturnType<typeof useGuideAdvance>;
  workspaceName: string;
  workspaceId: string;
  busy: boolean;
  onLater: (clearDraft?: boolean) => void;
}) {
  return (
    <>
      <GuideUrlDetails workspaceId={workspaceId} form={form} />
      <EditFields form={form} workspaceName={workspaceName} />
      {publish.published ? (
        <div className="shell-onboarding-actions">
          <Button variant="default" onClick={() => onLater(true)}>
            Done with branding
          </Button>
        </div>
      ) : publish.confirming ? (
        <PublishConfirm
          workspaceName={workspaceName}
          busy={busy}
          onCancel={() => publish.setConfirming(false)}
          onConfirm={() => void publish.publish()}
        />
      ) : (
        <GuideButtons
          form={form}
          busy={busy}
          workspaceName={workspaceName}
          draftSaved={advance.draftSaved}
          onLater={() => onLater()}
          onContinue={() => onLater(true)}
          onPublish={() => publish.setConfirming(true)}
          onSaveDraft={() => void advance.saveDraft(form)}
        />
      )}
    </>
  );
}

function BuildMode({
  form,
  workspaceName,
  onLater,
}: {
  form: IGuideFields;
  workspaceName: string;
  onLater: (clearDraft?: boolean) => void;
}) {
  return (
    <>
      <StyleGuideBuilderFields
        inputs={form.inputs}
        onChange={form.updateInput}
      />
      <StyleGuidePreview inputs={form.inputs} workspaceName={workspaceName} />
      <div className="shell-onboarding-actions">
        <Button onClick={() => onLater(true)}>Later</Button>
        <Button variant="default" onClick={form.useGenerated}>
          Use this draft
        </Button>
      </div>
    </>
  );
}

function PresetMode({
  form,
  onLater,
}: {
  form: IGuideFields;
  onLater: (clearDraft?: boolean) => void;
}) {
  return (
    <>
      <StyleGuidePresetPicker disabled={false} onPick={form.pickPreset} />
      <div className="shell-onboarding-actions">
        <Button onClick={() => onLater(true)}>Later</Button>
        <Button onClick={() => form.setMode("choices")}>Back</Button>
      </div>
    </>
  );
}

function StepStatus({
  published,
  error,
  workspaceName,
}: {
  published: boolean;
  error: string;
  workspaceName: string;
}) {
  return (
    <>
      {published ? (
        <p role="status" className="shell-form-success">
          Published to {workspaceName}.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="shell-form-error">
          {error}
        </p>
      ) : null}
    </>
  );
}

function ModeContent({
  form,
  publish,
  advance,
  workspaceName,
  workspaceId,
  busy,
  later,
}: {
  form: IGuideFields;
  publish: ReturnType<typeof useGuidePublish>;
  advance: ReturnType<typeof useGuideAdvance>;
  workspaceName: string;
  workspaceId: string;
  busy: boolean;
  later: (clearDraft?: boolean) => void;
}) {
  if (form.mode === "choices") {
    return (
      <GuideUrlIntro
        workspaceId={workspaceId}
        form={form}
        onLater={() => later()}
      />
    );
  }
  if (form.mode === "build") {
    return (
      <BuildMode form={form} workspaceName={workspaceName} onLater={later} />
    );
  }
  if (form.mode === "preset") {
    return <PresetMode form={form} onLater={later} />;
  }
  if (form.mode === "edit") {
    return (
      <EditMode
        form={form}
        publish={publish}
        advance={advance}
        workspaceName={workspaceName}
        workspaceId={workspaceId}
        busy={busy}
        onLater={later}
      />
    );
  }
  return null;
}

export function StyleGuideStep({
  record,
  workspaceId,
  workspaceName,
  next,
  onContinue,
}: {
  record: IOnboarding;
  workspaceId: string;
  workspaceName: string;
  next: IOnboardingStep;
  onContinue: () => void;
}) {
  const { transport, busy } = useOnboarding();
  const initialLoaded = !transport.getWorkspaceStyleGuide;
  const form = useGuideFields(record, workspaceName);
  useGuideLoad(workspaceId, form, initialLoaded);
  const publish = useGuidePublish(workspaceId, form);
  const advance = useGuideAdvance(next, record);
  const later = async (clearDraft = false) => {
    const ok = await advance.continueSetup(form, clearDraft);
    if (ok) onContinue();
  };
  if (!form.loaded && !initialLoaded) {
    return <p role="status">Loading company guide…</p>;
  }
  return (
    <div className="shell-onboarding-step">
      <StepStatus
        published={publish.published}
        error={form.error}
        workspaceName={workspaceName}
      />
      <ModeContent
        form={form}
        publish={publish}
        advance={advance}
        workspaceName={workspaceName}
        workspaceId={workspaceId}
        busy={busy}
        later={clearDraft => void later(clearDraft)}
      />
    </div>
  );
}
