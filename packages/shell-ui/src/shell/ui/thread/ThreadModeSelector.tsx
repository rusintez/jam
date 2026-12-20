import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IThreadMode } from "@uikit/shell-api/contracts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroupButton } from "@/components/ui/input-group";
import { ChevronDownIcon, HammerIcon, ListTodoIcon } from "lucide-react";
import { shell } from "../../shell";
import type { IShellTransport } from "../../transport/types";
import { capabilitiesForAccount } from "../../engine/permissions";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const MODES: Array<{
  id: IThreadMode;
  label: string;
  description: string;
}> = [
  { id: "build", label: "Build", description: "Make changes directly" },
  { id: "plan", label: "Plan", description: "Propose a plan before changes" },
];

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

function ModeIcon({ mode }: { mode: IThreadMode }) {
  return mode === "plan" ? (
    <ListTodoIcon size={14} aria-hidden="true" />
  ) : (
    <HammerIcon size={14} aria-hidden="true" />
  );
}

function ModeOption({
  id,
  label,
  description,
  busy,
}: {
  id: IThreadMode;
  label: string;
  description: string;
  busy: boolean;
}) {
  return (
    <DropdownMenuRadioItem value={id} disabled={busy} closeOnClick>
      <span className="shell-model-option">
        <span className="shell-model-option-name">{label}</span>
        <span className="shell-model-option-description">{description}</span>
      </span>
    </DropdownMenuRadioItem>
  );
}

function ModeOptions({
  mode,
  busy,
  onChoose,
}: {
  mode: IThreadMode;
  busy: boolean;
  onChoose: (mode: IThreadMode) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Thread mode</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={mode}
        onValueChange={value => {
          if (value === "plan" || value === "build") onChoose(value);
        }}
      >
        {MODES.map(item => (
          <ModeOption
            key={item.id}
            id={item.id}
            label={item.label}
            description={item.description}
            busy={busy}
          />
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}

function ModeMenu({
  mode,
  busy,
  onChoose,
}: {
  mode: IThreadMode;
  busy: boolean;
  onChoose: (mode: IThreadMode) => void;
}) {
  const label = mode === "plan" ? "Plan" : "Build";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <InputGroupButton
            size="sm"
            variant="ghost"
            className="shell-model-trigger shell-mode-trigger"
            data-mode={mode}
            disabled={busy}
            aria-label={`Thread mode: ${label}`}
            title={`Thread mode: ${label}`}
          />
        }
      >
        <ModeIcon mode={mode} />
        <span>{label}</span>
        <ChevronDownIcon size={10} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="shell-mode-menu"
        align="start"
        side="top"
        sideOffset={6}
      >
        <ModeOptions mode={mode} busy={busy} onChoose={onChoose} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const canEditMode = (
  state: ShellState,
  thread: NonNullable<ShellState["snapshot"]>["thread"],
  transport?: IShellTransport,
) => {
  if (!state.me || !state.home) return false;
  if (!capabilitiesForAccount(state.me, state.home).principal) return false;
  return !thread.readOnly && Boolean(transport?.setThreadMode);
};

export function ThreadModeSelector({
  state,
  api,
  transport,
}: {
  state: ShellState;
  api: ShellApi;
  transport?: IShellTransport;
}) {
  const thread = state.snapshot?.thread;
  const picker = useThreadModePicker(thread?.id, transport, api);
  if (!thread) return null;
  const mode: IThreadMode = thread.planMode ? "plan" : "build";
  if (!canEditMode(state, thread, transport)) {
    return mode === "plan" ? (
      <span className="shell-model-badge shell-mode-badge" title="Plan mode">
        <ModeIcon mode="plan" />
        <span>Plan</span>
      </span>
    ) : null;
  }
  return <ModeMenu mode={mode} busy={picker.busy} onChoose={picker.choose} />;
}
