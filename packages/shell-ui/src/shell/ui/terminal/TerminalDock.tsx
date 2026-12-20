import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import { TerminalIcon, XIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  clampTerminalHeight,
  TERMINAL_MAX_HEIGHT,
  TERMINAL_MIN_HEIGHT,
} from "../../engine/terminal";
import { BottomPanelResizer } from "../panel-resizer";
import { TerminalSession } from "./TerminalSession";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function TerminalDockHeader({
  name,
  onClose,
}: {
  name: string;
  onClose: () => void;
}) {
  return (
    <header className="shell-terminal-head">
      <span className="shell-terminal-title">
        <TerminalIcon size={14} aria-hidden="true" />
        <strong>{name}</strong>
        <span>Shell</span>
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close workspace shell"
        title="Close shell"
        onClick={onClose}
      >
        <XIcon size={14} aria-hidden="true" />
      </Button>
    </header>
  );
}

export function TerminalDock({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const workspaceId = state.home?.workspace.id;
  const sandboxId = state.terminalSandboxId;
  if (!state.terminalOpen || !workspaceId || !sandboxId) return null;
  const sandbox = state.home?.sandboxes.find(item => item.id === sandboxId);
  return (
    <section
      className="shell-terminal-dock"
      style={
        {
          "--shell-terminal-height": `${state.terminalHeight}px`,
        } as React.CSSProperties
      }
      aria-label="Workspace shell"
    >
      <BottomPanelResizer
        height={state.terminalHeight}
        min={TERMINAL_MIN_HEIGHT}
        max={TERMINAL_MAX_HEIGHT}
        label="Resize workspace shell"
        onResize={api.setTerminalHeight}
        clamp={clampTerminalHeight}
      />
      <TerminalDockHeader
        name={sandbox?.name ?? "Workspace"}
        onClose={api.closeTerminal}
      />
      <div className="shell-terminal-body">
        <TerminalSession
          key={`${workspaceId}:${sandboxId}`}
          workspaceId={workspaceId}
          sandboxId={sandboxId}
        />
      </div>
    </section>
  );
}
