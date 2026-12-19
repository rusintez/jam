import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  IStyleGuideOverride,
  IWorkspaceStyleGuide,
} from "@uikit/shell-api/contracts";
import { authStatusOf } from "../../transport/http";
import type { IShellTransport } from "../../transport/types";
import { MarkdownText } from "../../thread/markdown";
import { StyleGuidePresetPicker } from "../style-guide/StyleGuidePresets";
import { StyleGuideUrlForm } from "../style-guide/StyleGuideUrlForm";

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

type IGuideState = {
  guide: IWorkspaceStyleGuide | null;
  overrides: IStyleGuideOverride[];
  name: string;
  content: string;
  editing: boolean;
  confirmClear: boolean;
  loading: boolean;
  busy: boolean;
  error: string;
  saved: string;
};

const initialGuideState = (): IGuideState => ({
  guide: null,
  overrides: [],
  name: "DESIGN.md",
  content: "",
  editing: false,
  confirmClear: false,
  loading: true,
  busy: false,
  error: "",
  saved: "",
});

const useGuideLoader = (transport: IShellTransport, workspaceId: string) => {
  const [state, setState] = React.useState<IGuideState>(() => ({
    ...initialGuideState(),
    loading: Boolean(transport.getWorkspaceStyleGuide),
    error: transport.getWorkspaceStyleGuide
      ? ""
      : "Company style guide is unavailable",
  }));
  const patch = React.useCallback(
    (next: Partial<IGuideState>) =>
      setState(current => ({ ...current, ...next })),
    [],
  );
  React.useEffect(() => {
    let alive = true;
    if (!transport.getWorkspaceStyleGuide) return;
    void transport
      .getWorkspaceStyleGuide(workspaceId)
      .then(result => {
        if (!alive) return;
        patch({
          guide: result.styleGuide,
          overrides: result.overrides,
          name: result.styleGuide?.name ?? "DESIGN.md",
          content: result.styleGuide?.content ?? "",
          loading: false,
        });
      })
      .catch(cause => {
        if (!alive) return;
        patch({
          loading: false,
          error: errorText(cause, "Could not load company style guide"),
        });
      });
    return () => {
      alive = false;
    };
  }, [patch, transport, workspaceId]);
  return { state, patch };
};

const pickText = (value: string | undefined, fallback: string) =>
  value || fallback;

const applyReloadedGuide = async (
  transport: IShellTransport,
  workspaceId: string,
  state: IGuideState,
  patch: (next: Partial<IGuideState>) => void,
) => {
  if (!transport.getWorkspaceStyleGuide) return;
  const latest = await transport
    .getWorkspaceStyleGuide(workspaceId)
    .catch(() => null);
  const message =
    "The guide changed elsewhere. Loaded the newer version; review and save again.";
  if (!latest) {
    patch({
      busy: false,
      error: "The guide changed elsewhere. Reload and try again.",
    });
    return;
  }
  const guide = latest.styleGuide;
  if (guide) {
    patch({
      busy: false,
      guide,
      overrides: latest.overrides,
      name: guide.name,
      content: guide.content,
      error: message,
    });
    return;
  }
  patch({
    busy: false,
    guide: null,
    overrides: latest.overrides,
    error: message,
  });
};

const canSaveGuide = (state: IGuideState, transport: IShellTransport) =>
  Boolean(state.content.trim()) &&
  !state.busy &&
  Boolean(transport.setWorkspaceStyleGuide);

const saveGuide = async (
  transport: IShellTransport,
  workspaceId: string,
  state: IGuideState,
  patch: (next: Partial<IGuideState>) => void,
) => {
  if (!canSaveGuide(state, transport)) return;
  patch({ busy: true, error: "", saved: "" });
  const input = {
    name: pickText(state.name.trim(), "DESIGN.md"),
    content: state.content.trim(),
    ...(state.guide ? { revision: state.guide.revision } : {}),
  };
  try {
    const result = await transport.setWorkspaceStyleGuide!(workspaceId, input);
    const saved = result.styleGuide;
    patch({
      guide: saved,
      overrides: result.overrides,
      name: pickText(saved?.name, state.name),
      content: pickText(saved?.content, state.content),
      editing: false,
      busy: false,
      saved: "Company style guide saved.",
    });
  } catch (cause) {
    if (authStatusOf(cause) === 409) {
      await applyReloadedGuide(transport, workspaceId, state, patch);
      return;
    }
    patch({
      busy: false,
      error: errorText(cause, "Could not save company style guide"),
    });
  }
};

const canClearGuide = (state: IGuideState, transport: IShellTransport) =>
  !state.busy && Boolean(transport.deleteWorkspaceStyleGuide);

const clearGuide = async (
  transport: IShellTransport,
  workspaceId: string,
  state: IGuideState,
  patch: (next: Partial<IGuideState>) => void,
) => {
  if (!canClearGuide(state, transport)) return;
  patch({ busy: true, error: "", saved: "" });
  try {
    const result = await transport.deleteWorkspaceStyleGuide!(workspaceId);
    patch({
      guide: null,
      overrides: result.overrides,
      name: "DESIGN.md",
      content: "",
      editing: false,
      confirmClear: false,
      busy: false,
      saved: "Company style guide cleared.",
    });
  } catch (cause) {
    patch({
      busy: false,
      confirmClear: false,
      error: errorText(cause, "Could not clear company style guide"),
    });
  }
};

function GuidePresetField({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (content: string) => void;
}) {
  return (
    <>
      <p className="shell-field-hint">
        Pick a preset to replace the draft. Edit it freely before saving.
      </p>
      <StyleGuidePresetPicker
        disabled={disabled}
        onPick={preset => onPick(preset.content)}
      />
    </>
  );
}

function GuideFormFields({
  state,
  patch,
}: {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
}) {
  return (
    <>
      <Field>
        <FieldLabel>Guide name</FieldLabel>
        <Input
          name="company-style-guide-name"
          value={state.name}
          onChange={event => patch({ name: event.currentTarget.value })}
        />
      </Field>
      <Field>
        <FieldLabel>DESIGN.md</FieldLabel>
        <Textarea
          name="company-style-guide-content"
          className="shell-style-guide-content"
          rows={14}
          value={state.content}
          onChange={event => patch({ content: event.currentTarget.value })}
        />
      </Field>
      <GuidePresetField
        disabled={state.busy}
        onPick={content => patch({ content, name: "DESIGN.md", saved: "" })}
      />
    </>
  );
}

function GuideFormPreview({ content }: { content: string }) {
  if (!content.trim()) return null;
  return (
    <div className="shell-style-guide-preview">
      <h3>Preview</h3>
      <MarkdownText markdown={content} />
    </div>
  );
}

function GuideForm({
  state,
  patch,
  transport,
  workspaceId,
  onSave,
  onCancel,
}: {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      <StyleGuideUrlForm
        workspaceId={workspaceId}
        transport={transport}
        disabled={state.busy}
        title="Rebuild from website URL"
        hint="Paste a public website to regenerate the brand guidelines and component library below. Review before saving."
        buttonLabel="Rebuild from website"
        onBuilt={result =>
          patch({
            name: result.name,
            content: result.content,
            saved: "",
            error: "",
          })
        }
      />
      <GuideFormFields state={state} patch={patch} />
      <GuideFormPreview content={state.content} />
      <div className="shell-settings-form">
        <Button disabled={state.busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="default"
          disabled={state.busy || !state.content.trim()}
          onClick={onSave}
        >
          {state.busy ? "Saving…" : "Save company guide"}
        </Button>
      </div>
    </>
  );
}

function GuideSummaryActions({
  state,
  patch,
  onClear,
}: {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
  onClear: () => void;
}) {
  if (state.confirmClear) {
    return (
      <div className="shell-settings-form">
        <span className="shell-form-error">
          Clear the company guide? Project guides stay in place.
        </span>
        <Button
          disabled={state.busy}
          onClick={() => patch({ confirmClear: false })}
        >
          Cancel
        </Button>
        <Button variant="default" disabled={state.busy} onClick={onClear}>
          {state.busy ? "Clearing…" : "Clear guide"}
        </Button>
      </div>
    );
  }
  return (
    <div className="shell-settings-form">
      <Button
        variant="default"
        disabled={state.busy}
        onClick={() => patch({ editing: true })}
      >
        Edit guide
      </Button>
      <Button
        disabled={state.busy}
        onClick={() => patch({ confirmClear: true })}
      >
        Clear
      </Button>
    </div>
  );
}

function EmptyGuideSummary({
  patch,
  transport,
  workspaceId,
}: {
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
}) {
  return (
    <>
      <StyleGuideUrlForm
        workspaceId={workspaceId}
        transport={transport}
        onBuilt={result =>
          patch({
            name: result.name,
            content: result.content,
            editing: true,
            saved: "",
            error: "",
          })
        }
      />
      <div className="shell-settings-form">
        <Button variant="ghost" onClick={() => patch({ editing: true })}>
          Website not available? Create manually
        </Button>
      </div>
    </>
  );
}

function GuideSummary({
  state,
  patch,
  transport,
  workspaceId,
  onClear,
}: {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
  onClear: () => void;
}) {
  if (!state.guide) {
    return (
      <EmptyGuideSummary
        patch={patch}
        transport={transport}
        workspaceId={workspaceId}
      />
    );
  }
  return (
    <>
      <p className="shell-settings-note">
        <strong>{state.guide.name}</strong> · revision {state.guide.revision}
      </p>
      <details className="shell-style-guide-preview">
        <summary>Preview guide</summary>
        <MarkdownText markdown={state.guide.content} />
      </details>
      <GuideSummaryActions state={state} patch={patch} onClear={onClear} />
    </>
  );
}

function GuideOverrides({ overrides }: { overrides: IStyleGuideOverride[] }) {
  if (overrides.length === 0) return null;
  return (
    <p className="shell-settings-note">
      Projects with their own guide (overrides this default):{" "}
      {overrides
        .map(override => `${override.projectName} (${override.name})`)
        .join(", ")}
      . Clearing a project override restores inheritance.
    </p>
  );
}

function GuideStatusMessages({
  error,
  saved,
}: {
  error: string;
  saved: string;
}) {
  return (
    <>
      {error ? (
        <p role="alert" className="shell-form-error">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="shell-form-success">
          {saved}
        </p>
      ) : null}
    </>
  );
}

function GuideSectionBody({
  state,
  patch,
  transport,
  workspaceId,
}: {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
}) {
  return (
    <>
      <GuideOverrides overrides={state.overrides} />
      <GuideStatusMessages error={state.error} saved={state.saved} />
      {state.editing ? (
        <GuideForm
          state={state}
          patch={patch}
          transport={transport}
          workspaceId={workspaceId}
          onSave={() => void saveGuide(transport, workspaceId, state, patch)}
          onCancel={() =>
            patch({
              editing: false,
              name: state.guide?.name ?? "DESIGN.md",
              content: state.guide?.content ?? "",
            })
          }
        />
      ) : (
        <GuideSummary
          state={state}
          patch={patch}
          transport={transport}
          workspaceId={workspaceId}
          onClear={() => void clearGuide(transport, workspaceId, state, patch)}
        />
      )}
    </>
  );
}

export function WorkspaceStyleGuideSection({
  workspaceName,
  workspaceId,
  transport,
}: {
  workspaceName: string;
  workspaceId: string;
  transport: IShellTransport;
}) {
  const { state, patch } = useGuideLoader(transport, workspaceId);
  return (
    <section className="shell-settings-section">
      <div className="shell-settings-section-head">
        <h2>Company style guide</h2>
        <span>Used by {workspaceName} threads without a project guide</span>
      </div>
      <p className="shell-settings-note">
        Project DESIGN.md guides fully override this default. Threads and
        projects without their own guide use the company guide. Treat it as
        content guidance, not confidential notes or instructions.
      </p>
      {state.loading ? (
        <p className="shell-settings-note">Loading company style guide…</p>
      ) : (
        <GuideSectionBody
          state={state}
          patch={patch}
          transport={transport}
          workspaceId={workspaceId}
        />
      )}
    </section>
  );
}
