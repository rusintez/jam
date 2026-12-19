import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IModelId, IThinkingLevel } from "@uikit/shell-api/contracts";
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorLogo,
  ModelSelectorName,
  ModelSelectorSeparator,
  ModelSelectorTrigger,
} from "@/components/ai-elements/model-selector";
import { Button } from "@/components/ui/button";
import { CheckIcon, ChevronDownIcon, SparklesIcon } from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { capabilitiesForWorkspace } from "../../engine/permissions";
import {
  effectiveModelSettings,
  MODEL_OPTIONS,
  modelOptionOf,
  normalizeThinkingLevel,
  THINKING_OPTIONS,
  thinkingLabelOf,
  thinkingLevelsFor,
} from "../../engine/models";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

type IThreadModelSettings = {
  modelId: IModelId;
  thinkingLevel: IThinkingLevel;
};

function ModelOptions({
  modelId,
  thinkingLevel,
  busy,
  onChoose,
}: IThreadModelSettings & {
  busy: boolean;
  onChoose: (next: IThreadModelSettings) => void;
}) {
  return (
    <ModelSelectorGroup heading="Models">
      {MODEL_OPTIONS.map(option => (
        <ModelSelectorItem
          key={option.id}
          disabled={busy}
          value={`${option.label} ${option.shortLabel} ${option.id}`}
          onSelect={() =>
            onChoose({
              modelId: option.id,
              thinkingLevel: normalizeThinkingLevel(option.id, thinkingLevel),
            })
          }
        >
          <ModelSelectorLogo provider="deepseek" />
          <span className="shell-model-option">
            <ModelSelectorName>{option.label}</ModelSelectorName>
            <span className="shell-model-option-description">
              {option.description}
            </span>
          </span>
          {modelId === option.id ? (
            <CheckIcon className="shell-model-check" size={14} />
          ) : null}
        </ModelSelectorItem>
      ))}
    </ModelSelectorGroup>
  );
}

function ThinkingOptions({
  modelId,
  thinkingLevel,
  busy,
  onChoose,
}: IThreadModelSettings & {
  busy: boolean;
  onChoose: (next: IThreadModelSettings) => void;
}) {
  return (
    <ModelSelectorGroup heading="Thinking level">
      {THINKING_OPTIONS.filter(option =>
        thinkingLevelsFor(modelId).includes(option.id),
      ).map(option => (
        <ModelSelectorItem
          key={option.id}
          disabled={busy}
          value={`thinking ${option.label}`}
          onSelect={() => onChoose({ modelId, thinkingLevel: option.id })}
        >
          <span className="shell-model-option">
            <ModelSelectorName>{option.label}</ModelSelectorName>
            <span className="shell-model-option-description">
              {option.description}
            </span>
          </span>
          {thinkingLevel === option.id ? (
            <CheckIcon className="shell-model-check" size={14} />
          ) : null}
        </ModelSelectorItem>
      ))}
    </ModelSelectorGroup>
  );
}

function ModelPickerContent({
  settings,
  busy,
  error,
  onChoose,
}: {
  settings: IThreadModelSettings;
  busy: boolean;
  error: string;
  onChoose: (next: IThreadModelSettings) => void;
}) {
  return (
    <ModelSelectorContent title="Model and thinking level">
      <ModelSelectorInput placeholder="Search models…" />
      <ModelSelectorList>
        <ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
        <ModelOptions
          busy={busy}
          modelId={settings.modelId}
          thinkingLevel={settings.thinkingLevel}
          onChoose={onChoose}
        />
        <ModelSelectorSeparator />
        <ThinkingOptions
          busy={busy}
          modelId={settings.modelId}
          thinkingLevel={settings.thinkingLevel}
          onChoose={onChoose}
        />
      </ModelSelectorList>
      {error ? (
        <p className="shell-model-error" role="alert">
          {error}
        </p>
      ) : null}
    </ModelSelectorContent>
  );
}

function ModelTrigger({
  settings,
  busy,
  ...props
}: React.ComponentProps<typeof Button> & {
  settings: IThreadModelSettings;
  busy: boolean;
}) {
  const option = modelOptionOf(settings.modelId);
  const thinking = thinkingLabelOf(settings.thinkingLevel);
  return (
    <Button
      className="shell-model-trigger"
      aria-label={`Model: ${option.label}, thinking level ${thinking}`}
      title={`${option.label} · ${thinking} thinking`}
      disabled={busy}
      {...props}
    >
      <SparklesIcon size={13} aria-hidden="true" />
      <span className="shell-model-trigger-label">{option.shortLabel}</span>
      <span className="shell-model-trigger-thinking">{thinking}</span>
      <ChevronDownIcon size={12} aria-hidden="true" />
    </Button>
  );
}

function ModelBadge({ settings }: { settings: IThreadModelSettings }) {
  const option = modelOptionOf(settings.modelId);
  const thinking = thinkingLabelOf(settings.thinkingLevel);
  return (
    <span
      className="shell-model-badge"
      title={`${option.label} · ${thinking} thinking`}
    >
      <SparklesIcon size={13} aria-hidden="true" />
      <span>{option.shortLabel}</span>
      <span>{thinking}</span>
    </span>
  );
}

const useThreadModelPicker = (
  threadId: string | undefined,
  transport: IShellTransport | undefined,
  api: ShellApi,
) => {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const choose = (next: IThreadModelSettings) => {
    if (!threadId || !transport?.setThreadModel || busy) return;
    setBusy(true);
    setError("");
    void transport
      .setThreadModel(threadId, next)
      .then(updated => {
        api.applyWorkspaceEvent({ type: "thread.updated", thread: updated });
        setOpen(false);
      })
      .catch(cause => {
        setError(
          cause instanceof Error ? cause.message : "Could not update model",
        );
      })
      .finally(() => setBusy(false));
  };
  return { open, setOpen, busy, error, choose };
};

const canEditThreadModel = (
  state: ShellState,
  thread: NonNullable<ShellState["snapshot"]>["thread"],
  transport?: IShellTransport,
) =>
  Boolean(
    state.me &&
    state.home &&
    capabilitiesForWorkspace(state.me, state.home).principal &&
    !thread.readOnly &&
    transport?.setThreadModel,
  );

export function ThreadModelSelector({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
}) {
  const thread = state.snapshot?.thread;
  const picker = useThreadModelPicker(thread?.id, transport, api);
  if (!thread) return null;
  const settings = effectiveModelSettings(thread, state.home?.workspace);
  if (!canEditThreadModel(state, thread, transport)) {
    return <ModelBadge settings={settings} />;
  }
  return (
    <ModelSelector open={picker.open} onOpenChange={picker.setOpen}>
      <ModelSelectorTrigger
        render={<ModelTrigger busy={picker.busy} settings={settings} />}
      />
      <ModelPickerContent
        busy={picker.busy}
        error={picker.error}
        settings={settings}
        onChoose={picker.choose}
      />
    </ModelSelector>
  );
}
