import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";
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
import { brandPreview } from "../../engine/brand-preview";
import { BrandPreview } from "../style-guide/BrandPreview";
import { StyleGuideUrlForm } from "../style-guide/StyleGuideUrlForm";
import { BRAND_RETURN_STORAGE_KEY } from "../../engine/setup";
import { useWorkspaceSetupOptional } from "../setup/WorkspaceSetupProvider";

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
  onChanged?: () => void,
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
    onChanged?.();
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
  onChanged?: () => void,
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
    onChanged?.();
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
  const [startEditing] = React.useState(
    () => Boolean(state.guide) || !brandPreview(state.content),
  );
  return (
    <>
      <BrandPreview content={state.content} />
      <details open={startEditing} className="shell-style-guide-url-details">
        <summary>Edit guide or use a preset</summary>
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
      </details>
    </>
  );
}

function GuideFormPreview({ content }: { content: string }) {
  if (!content.trim()) return null;
  return (
    <details className="shell-style-guide-preview">
      <summary>Review guidelines and components</summary>
      <MarkdownText markdown={content} />
    </details>
  );
}

type IGuideFormProps = {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
  autoFocusUrl?: boolean;
  onSave: () => void;
  onCancel: () => void;
};

function GuideForm({
  state,
  patch,
  transport,
  workspaceId,
  autoFocusUrl = false,
  onSave,
  onCancel,
}: IGuideFormProps) {
  return (
    <>
      <details className="shell-style-guide-url-details">
        <summary>Rebuild from a website</summary>
        <StyleGuideUrlForm
          workspaceId={workspaceId}
          transport={transport}
          disabled={state.busy}
          autoFocus={autoFocusUrl}
          hint="Paste a public website to regenerate the brand guidelines and component library below. Review before saving."
          onBuilt={result =>
            patch({
              name: result.name,
              content: result.content,
              saved: "",
              error: "",
            })
          }
        />
      </details>
      <GuideFormFields state={state} patch={patch} />
      <GuideFormPreview content={state.content} />
      <p className="shell-field-hint">
        Saving shares this guide with collaborators in threads that use the
        company default.
      </p>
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
  autoFocus,
}: {
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
  autoFocus: boolean;
}) {
  return (
    <>
      <StyleGuideUrlForm
        workspaceId={workspaceId}
        transport={transport}
        autoFocus={autoFocus}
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
  autoFocusUrl,
  onClear,
}: {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
  autoFocusUrl: boolean;
  onClear: () => void;
}) {
  if (!state.guide) {
    return (
      <EmptyGuideSummary
        patch={patch}
        transport={transport}
        workspaceId={workspaceId}
        autoFocus={autoFocusUrl}
      />
    );
  }
  return (
    <>
      <p className="shell-settings-note">
        <strong>{state.guide.name}</strong> · revision {state.guide.revision}
      </p>
      <BrandPreview content={state.guide.content} />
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

const cancelEditing = (
  state: IGuideState,
  patch: (next: Partial<IGuideState>) => void,
) => {
  patch({
    editing: false,
    name: state.guide?.name ?? "DESIGN.md",
    content: state.guide?.content ?? "",
  });
};

const guideHandlers = (
  state: IGuideState,
  patch: (next: Partial<IGuideState>) => void,
  transport: IShellTransport,
  workspaceId: string,
  onGuideChanged: () => void,
) => ({
  onSave: () => {
    void saveGuide(transport, workspaceId, state, patch, onGuideChanged);
  },
  onClear: () => {
    void clearGuide(transport, workspaceId, state, patch, onGuideChanged);
  },
  onCancel: () => cancelEditing(state, patch),
});

function GuideSectionBody({
  state,
  patch,
  transport,
  workspaceId,
  focus,
  onGuideChanged,
}: {
  state: IGuideState;
  patch: (next: Partial<IGuideState>) => void;
  transport: IShellTransport;
  workspaceId: string;
  focus: "url" | "edit" | null;
  onGuideChanged: () => void;
}) {
  const handlers = guideHandlers(
    state,
    patch,
    transport,
    workspaceId,
    onGuideChanged,
  );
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
          autoFocusUrl={focus === "url"}
          onSave={handlers.onSave}
          onCancel={handlers.onCancel}
        />
      ) : (
        <GuideSummary
          state={state}
          patch={patch}
          transport={transport}
          workspaceId={workspaceId}
          autoFocusUrl={focus === "url"}
          onClear={handlers.onClear}
        />
      )}
    </>
  );
}

const readBrandReturn = () => {
  try {
    return globalThis.sessionStorage?.getItem(BRAND_RETURN_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
};

const clearBrandReturn = () => {
  try {
    globalThis.sessionStorage?.removeItem(BRAND_RETURN_STORAGE_KEY);
  } catch {
    // Ignore unavailable storage.
  }
};

const useGuideFocus = (
  focus: "url" | "edit" | null,
  state: IGuideState,
  patch: (next: Partial<IGuideState>) => void,
) => {
  const appliedFocus = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!focus || state.loading) return;
    if (appliedFocus.current === focus) return;
    appliedFocus.current = focus;
    window.requestAnimationFrame(() => {
      document
        .getElementById("company-style-guide")
        ?.scrollIntoView({ block: "start" });
      if (focus !== "url") return;
      document
        .querySelector<HTMLInputElement>('[name="company-style-guide-url"]')
        ?.focus();
    });
    if (focus === "edit" && state.guide) patch({ editing: true });
  }, [focus, patch, state.guide, state.loading]);
};

function BrandReturnButton({ returnTo }: { returnTo: string | null }) {
  const navigate = useNavigate();
  if (!returnTo) return null;
  const back = () => {
    clearBrandReturn();
    navigate(returnTo);
  };
  return (
    <div className="shell-settings-form">
      <Button variant="ghost" onClick={back}>
        Back to Studio
      </Button>
    </div>
  );
}

function GuideIntro({ workspaceName }: { workspaceName: string }) {
  return (
    <>
      <div className="shell-settings-section-head">
        <h2>Company style guide</h2>
        <span>Used by {workspaceName} threads without a project guide</span>
      </div>
      <p className="shell-settings-note">
        Project DESIGN.md guides fully override this default. Threads and
        projects without their own guide use the company guide. Treat it as
        content guidance, not confidential notes or instructions.
      </p>
    </>
  );
}

export function WorkspaceStyleGuideSection({
  workspaceName,
  workspaceId,
  transport,
  focus = null,
}: {
  workspaceName: string;
  workspaceId: string;
  transport: IShellTransport;
  focus?: "url" | "edit" | null;
}) {
  const location = useLocation();
  const setup = useWorkspaceSetupOptional();
  const { state, patch } = useGuideLoader(transport, workspaceId);
  useGuideFocus(focus, state, patch);
  const fromStudio =
    new URLSearchParams(location.search).get("from") === "studio";
  const returnTo = fromStudio ? readBrandReturn() : null;
  return (
    <section id="company-style-guide" className="shell-settings-section">
      <BrandReturnButton returnTo={returnTo} />
      <GuideIntro workspaceName={workspaceName} />
      {state.loading ? (
        <p className="shell-settings-note">Loading company style guide…</p>
      ) : (
        <GuideSectionBody
          state={state}
          patch={patch}
          transport={transport}
          workspaceId={workspaceId}
          focus={focus}
          onGuideChanged={() => void setup?.refresh()}
        />
      )}
    </section>
  );
}
