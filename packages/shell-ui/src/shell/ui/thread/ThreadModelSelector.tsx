import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IModelId, IThinkingLevel } from "@uikit/shell-api/contracts";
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
import { Settings2Icon } from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { capabilitiesForAccount } from "../../engine/permissions";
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

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

type IThreadModelSettings = {
  modelId: IModelId;
  thinkingLevel: IThinkingLevel;
};

type IModelMenuProps = {
  settings: IThreadModelSettings;
  busy: boolean;
  onChoose: (next: IThreadModelSettings) => void;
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

const canEditThreadModel = (
  state: ShellState,
  thread: NonNullable<ShellState["snapshot"]>["thread"],
  transport?: IShellTransport,
) =>
  Boolean(
    state.me &&
    state.home &&
    capabilitiesForAccount(state.me, state.home).principal &&
    !thread.readOnly &&
    transport?.setThreadModel,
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

function ModelOptionItem({
  value,
  label,
  description,
  busy,
}: {
  value: string;
  label: string;
  description: string;
  busy: boolean;
}) {
  return (
    <DropdownMenuRadioItem value={value} disabled={busy} closeOnClick>
      <span className="shell-model-option">
        <span className="shell-model-option-name">{label}</span>
        <span className="shell-model-option-description">{description}</span>
      </span>
    </DropdownMenuRadioItem>
  );
}

function ModelRadioGroup({ settings, busy, onChoose }: IModelMenuProps) {
  return (
    <DropdownMenuRadioGroup
      value={settings.modelId}
      onValueChange={value => {
        if (!isModelId(value)) return;
        onChoose({
          modelId: value,
          thinkingLevel: normalizeThinkingLevel(value, settings.thinkingLevel),
        });
      }}
    >
      {MODEL_OPTIONS.map(model => (
        <ModelOptionItem
          key={model.id}
          value={model.id}
          label={model.label}
          description={model.description}
          busy={busy}
        />
      ))}
    </DropdownMenuRadioGroup>
  );
}

function ThinkingRadioGroup({ settings, busy, onChoose }: IModelMenuProps) {
  const levels = THINKING_OPTIONS.filter(item =>
    thinkingLevelsFor(settings.modelId).includes(item.id),
  );
  return (
    <DropdownMenuRadioGroup
      value={settings.thinkingLevel}
      onValueChange={value => {
        if (
          !isThinkingLevel(value) ||
          !thinkingLevelsFor(settings.modelId).includes(value)
        ) {
          return;
        }
        onChoose({ modelId: settings.modelId, thinkingLevel: value });
      }}
    >
      {levels.map(level => (
        <ModelOptionItem
          key={level.id}
          value={level.id}
          label={level.label}
          description={level.description}
          busy={busy}
        />
      ))}
    </DropdownMenuRadioGroup>
  );
}

function ModelMenuContent({ settings, busy, onChoose }: IModelMenuProps) {
  return (
    <DropdownMenuContent
      className="shell-model-menu"
      align="end"
      side="top"
      sideOffset={6}
    >
      <DropdownMenuGroup>
        <DropdownMenuLabel>Model</DropdownMenuLabel>
        <ModelRadioGroup settings={settings} busy={busy} onChoose={onChoose} />
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Thinking level</DropdownMenuLabel>
        <ThinkingRadioGroup
          settings={settings}
          busy={busy}
          onChoose={onChoose}
        />
      </DropdownMenuGroup>
    </DropdownMenuContent>
  );
}

function ModelMenu({ settings, busy, onChoose }: IModelMenuProps) {
  const option = modelOptionOf(settings.modelId);
  const thinking = thinkingLabelOf(settings.thinkingLevel);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <InputGroupButton
            size="sm"
            variant="ghost"
            className="shell-model-trigger shell-model-icon-trigger"
            disabled={busy}
            aria-label={`Model and thinking: ${option.label}, ${thinking}`}
            title={`${option.label} · ${thinking} thinking`}
          />
        }
      >
        <Settings2Icon size={15} aria-hidden="true" />
      </DropdownMenuTrigger>
      <ModelMenuContent settings={settings} busy={busy} onChoose={onChoose} />
    </DropdownMenu>
  );
}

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
    <ModelMenu
      settings={settings}
      busy={picker.busy}
      onChoose={picker.choose}
    />
  );
}
