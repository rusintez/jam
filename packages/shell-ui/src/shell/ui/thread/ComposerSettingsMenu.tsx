import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type {
  IModelId,
  IThinkingLevel,
  IThreadMode,
} from "@uikit/shell-api/contracts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroupButton } from "@/components/ui/input-group";
import { ListTodoIcon, Settings2Icon } from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import {
  effectiveModelSettings,
  isModelId,
  isThinkingLevel,
  MODEL_OPTIONS,
  modelOptionOf,
  normalizeThinkingLevel,
  THINKING_OPTIONS,
  thinkingLabelOf,
  thinkingLevelsFor,
} from "../../engine/models";
import { capabilitiesForThread } from "../../engine/permissions";
import {
  SPEECH_LANGUAGES,
  speechLanguageOption,
  type SpeechLanguage,
} from "../../engine/speech";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

type IThreadModelSettings = {
  modelId: IModelId;
  thinkingLevel: IThinkingLevel;
};

type ISettingsOption = {
  value: string;
  label: string;
  description: string;
};

type IThreadModeOption = {
  id: IThreadMode;
  label: string;
  description: string;
};

const MODES: readonly IThreadModeOption[] = [
  { id: "build", label: "Build", description: "Make changes directly" },
  { id: "plan", label: "Plan", description: "Propose a plan before changes" },
];

const MODE_ITEMS: readonly ISettingsOption[] = MODES.map(mode => ({
  value: mode.id,
  label: mode.label,
  description: mode.description,
}));

const MODEL_ITEMS: readonly ISettingsOption[] = MODEL_OPTIONS.map(model => ({
  value: model.id,
  label: model.label,
  description: model.description,
}));

const SPEECH_ITEMS: readonly ISettingsOption[] = SPEECH_LANGUAGES.map(item => ({
  value: item.code,
  label: item.label,
  description: item.nativeLabel,
}));

const thinkingItemsFor = (modelId: IModelId): ISettingsOption[] => {
  const allowed = thinkingLevelsFor(modelId);
  return THINKING_OPTIONS.filter(item => allowed.includes(item.id)).map(
    item => ({
      value: item.id,
      label: item.label,
      description: item.description,
    }),
  );
};

const useThreadModelPicker = (
  threadId: string | undefined,
  transport: IShellTransport | undefined,
  api: ShellApi,
) => {
  const [busy, setBusy] = React.useState(false);
  const choose = (next: IThreadModelSettings) => {
    if (!threadId || !transport?.setThreadModel || busy) return;
    setBusy(true);
    void transport
      .setThreadModel(threadId, next)
      .then(updated => {
        api.applyAccountEvent({ type: "thread.updated", thread: updated });
      })
      .catch(cause => {
        api.setError(
          cause instanceof Error ? cause.message : "Could not update model",
        );
      })
      .finally(() => setBusy(false));
  };
  return { busy, choose };
};

const useThreadModePicker = (
  threadId: string | undefined,
  transport: IShellTransport | undefined,
  api: ShellApi,
) => {
  const [busy, setBusy] = React.useState(false);
  const choose = (mode: IThreadMode) => {
    if (!threadId || !transport?.setThreadMode || busy) return;
    setBusy(true);
    void transport
      .setThreadMode(threadId, { mode })
      .then(updated => {
        api.applyAccountEvent({ type: "thread.updated", thread: updated });
      })
      .catch(cause => {
        api.setError(
          cause instanceof Error
            ? cause.message
            : "Could not update thread mode",
        );
      })
      .finally(() => setBusy(false));
  };
  return { busy, choose };
};

const canEditThreadModel = (
  state: ShellState,
  thread: NonNullable<ShellState["snapshot"]>["thread"],
  transport?: IShellTransport,
) =>
  Boolean(
    state.me &&
    state.home &&
    capabilitiesForThread(state.me, state.home, thread).principal &&
    !thread.readOnly &&
    transport?.setThreadModel,
  );

const canEditThreadMode = (
  state: ShellState,
  thread: NonNullable<ShellState["snapshot"]>["thread"],
  transport?: IShellTransport,
) =>
  Boolean(
    state.me &&
    state.home &&
    capabilitiesForThread(state.me, state.home, thread).principal &&
    !thread.readOnly &&
    transport?.setThreadMode,
  );

function ModelBadge({ settings }: { settings: IThreadModelSettings }) {
  const option = modelOptionOf(settings.modelId);
  const thinking = thinkingLabelOf(settings.thinkingLevel);
  return (
    <span
      className="shell-model-badge"
      title={`${option.label} · ${thinking} thinking`}
    >
      <Settings2Icon size={13} aria-hidden="true" />
      <span>{option.shortLabel}</span>
      <span>{thinking}</span>
    </span>
  );
}

function ModeBadge() {
  return (
    <span className="shell-model-badge shell-mode-badge" title="Plan mode">
      <ListTodoIcon size={14} aria-hidden="true" />
      <span>Plan</span>
    </span>
  );
}

function OptionGroup({
  label,
  value,
  options,
  busy,
  onChoose,
}: {
  label: string;
  value: string;
  options: readonly ISettingsOption[];
  busy: boolean;
  onChoose: (value: string) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{label}</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={value} onValueChange={onChoose}>
        {options.map(option => (
          <DropdownMenuRadioItem
            key={option.value}
            value={option.value}
            disabled={busy}
            closeOnClick
          >
            <span className="shell-model-option">
              <span className="shell-model-option-name">{option.label}</span>
              <span className="shell-model-option-description">
                {option.description}
              </span>
            </span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}

function ModelSettingsGroup({
  settings,
  busy,
  onChoose,
}: {
  settings: IThreadModelSettings;
  busy: boolean;
  onChoose: (next: IThreadModelSettings) => void;
}) {
  const chooseModel = (value: string) => {
    if (!isModelId(value)) return;
    onChoose({
      modelId: value,
      thinkingLevel: normalizeThinkingLevel(value, settings.thinkingLevel),
    });
  };
  const chooseThinking = (value: string) => {
    if (!isThinkingLevel(value)) return;
    if (!thinkingLevelsFor(settings.modelId).includes(value)) return;
    onChoose({ modelId: settings.modelId, thinkingLevel: value });
  };
  return (
    <>
      <OptionGroup
        label="Model"
        value={settings.modelId}
        options={MODEL_ITEMS}
        busy={busy}
        onChoose={chooseModel}
      />
      <DropdownMenuSeparator />
      <OptionGroup
        label="Thinking level"
        value={settings.thinkingLevel}
        options={thinkingItemsFor(settings.modelId)}
        busy={busy}
        onChoose={chooseThinking}
      />
    </>
  );
}

function ModeSettingsGroup({
  mode,
  busy,
  onChoose,
}: {
  mode: IThreadMode;
  busy: boolean;
  onChoose: (mode: IThreadMode) => void;
}) {
  const chooseMode = (value: string) => {
    if (value === "plan" || value === "build") onChoose(value);
  };
  return (
    <OptionGroup
      label="Mode"
      value={mode}
      options={MODE_ITEMS}
      busy={busy}
      onChoose={chooseMode}
    />
  );
}

function LanguageSettingsGroup({
  language,
  onChoose,
}: {
  language: SpeechLanguage;
  onChoose: (language: SpeechLanguage) => void;
}) {
  const chooseLanguage = (value: string) => {
    if (value === "auto" || value === "en" || value === "ru") onChoose(value);
  };
  return (
    <OptionGroup
      label="Dictation language"
      value={language}
      options={SPEECH_ITEMS}
      busy={false}
      onChoose={chooseLanguage}
    />
  );
}

type IComposerSettingsContentProps = {
  canModel: boolean;
  canMode: boolean;
  speechReady: boolean;
  settings: IThreadModelSettings;
  mode: IThreadMode;
  speechLanguage: SpeechLanguage;
  busy: boolean;
  onModel: (next: IThreadModelSettings) => void;
  onMode: (mode: IThreadMode) => void;
  onLanguage: (language: SpeechLanguage) => void;
};

function ComposerSettingsSections(props: IComposerSettingsContentProps) {
  const { canModel, canMode, speechReady, settings, mode, speechLanguage } =
    props;
  const sections = [
    canModel ? (
      <ModelSettingsGroup
        key="model"
        settings={settings}
        busy={props.busy}
        onChoose={props.onModel}
      />
    ) : null,
    canMode ? (
      <ModeSettingsGroup
        key="mode"
        mode={mode}
        busy={props.busy}
        onChoose={props.onMode}
      />
    ) : null,
    speechReady ? (
      <LanguageSettingsGroup
        key="language"
        language={speechLanguage}
        onChoose={props.onLanguage}
      />
    ) : null,
  ].filter((section): section is React.ReactElement => section !== null);
  return (
    <>
      {sections.map((section, index) => (
        <React.Fragment key={section.key}>
          {index > 0 ? <DropdownMenuSeparator /> : null}
          {section}
        </React.Fragment>
      ))}
    </>
  );
}

function ComposerSettingsContent(props: IComposerSettingsContentProps) {
  return (
    <DropdownMenuContent
      className="shell-model-menu shell-composer-settings-menu"
      align="end"
      side="top"
      sideOffset={6}
    >
      <ComposerSettingsSections {...props} />
    </DropdownMenuContent>
  );
}

function ComposerSettingsBadges({
  canModel,
  canMode,
  mode,
  settings,
}: {
  canModel: boolean;
  canMode: boolean;
  mode: IThreadMode;
  settings: IThreadModelSettings;
}) {
  return (
    <>
      {!canModel ? <ModelBadge settings={settings} /> : null}
      {!canMode && mode === "plan" ? <ModeBadge /> : null}
    </>
  );
}

function ComposerSettingsDropdown(props: IComposerSettingsContentProps) {
  const summary = settingsSummary(
    props.settings,
    props.mode,
    props.speechReady,
    props.speechLanguage,
  );
  return (
    <DropdownMenu>
      <ComposerSettingsTrigger
        summary={summary}
        mode={props.mode}
        busy={props.busy}
      />
      <ComposerSettingsContent {...props} />
    </DropdownMenu>
  );
}

function ComposerSettingsTrigger({
  summary,
  mode,
  busy,
}: {
  summary: string;
  mode: IThreadMode;
  busy: boolean;
}) {
  return (
    <DropdownMenuTrigger
      render={
        <InputGroupButton
          size="sm"
          variant="ghost"
          className="shell-model-trigger shell-model-icon-trigger shell-composer-settings-trigger"
          data-mode={mode}
          disabled={busy}
          aria-label={`Composer settings: ${summary}`}
          title={summary}
        />
      }
    >
      <Settings2Icon size={15} aria-hidden="true" />
    </DropdownMenuTrigger>
  );
}

const settingsSummary = (
  settings: IThreadModelSettings,
  mode: IThreadMode,
  speechReady: boolean,
  speechLanguage: SpeechLanguage,
) => {
  const model = modelOptionOf(settings.modelId);
  const thinking = thinkingLabelOf(settings.thinkingLevel);
  const modeLabel = mode === "plan" ? "Plan" : "Build";
  const speech = speechReady
    ? ` · Dictation ${speechLanguageOption(speechLanguage).label}`
    : "";
  return `${model.label} · ${thinking} thinking · ${modeLabel} mode${speech}`;
};

const resolveComposerSettings = (
  state: ShellState,
  thread: NonNullable<ShellState["snapshot"]>["thread"],
  transport?: IShellTransport,
) => ({
  settings: effectiveModelSettings(thread, state.home?.workspace),
  mode: (thread.planMode ? "plan" : "build") as IThreadMode,
  canModel: canEditThreadModel(state, thread, transport),
  canMode: canEditThreadMode(state, thread, transport),
});

export function ComposerSettingsMenu({
  state,
  api,
  transport,
  speechReady,
  speechLanguage,
  onSpeechLanguageChange,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
  speechReady: boolean;
  speechLanguage: SpeechLanguage;
  onSpeechLanguageChange: (language: SpeechLanguage) => void;
}) {
  const thread = state.snapshot?.thread;
  const threadId = thread?.id;
  const modelPicker = useThreadModelPicker(threadId, transport, api);
  const modePicker = useThreadModePicker(threadId, transport, api);
  if (!thread) return null;
  const resolved = resolveComposerSettings(state, thread, transport);
  const hasMenu = resolved.canModel || resolved.canMode || speechReady;
  const busy = modelPicker.busy || modePicker.busy;
  return (
    <>
      <ComposerSettingsBadges
        canModel={resolved.canModel}
        canMode={resolved.canMode}
        mode={resolved.mode}
        settings={resolved.settings}
      />
      {hasMenu ? (
        <ComposerSettingsDropdown
          canModel={resolved.canModel}
          canMode={resolved.canMode}
          speechReady={speechReady}
          settings={resolved.settings}
          mode={resolved.mode}
          speechLanguage={speechLanguage}
          busy={busy}
          onModel={modelPicker.choose}
          onMode={modePicker.choose}
          onLanguage={onSpeechLanguageChange}
        />
      ) : null}
    </>
  );
}
