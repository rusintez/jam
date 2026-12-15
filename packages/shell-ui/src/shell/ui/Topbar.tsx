import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { shell } from "../shell";
import { threadTitle } from "./sidebar/Sidebar";
import { MenuIcon, PanelIcon, SparkIcon } from "./icons";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

function DemoToggle({
  mode,
  onToggle,
}: {
  mode: "principal" | "member";
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="shell-demo-toggle"
      onClick={onToggle}
      title="Switch fixture preview role"
    >
      <span>Preview</span>
      <strong>{mode === "principal" ? "Principal" : "Teammate"}</strong>
      <span className="shell-demo-swap">⇄</span>
    </button>
  );
}

function TopbarActions({
  state,
  api,
  demo,
  demoMode,
  onToggleDemo,
}: {
  state: ShellState;
  api: ShellApi;
  demo: boolean;
  demoMode: "principal" | "member";
  onToggleDemo?: () => void;
}) {
  const showContext = state.activeNav === "thread" || state.activeNav === "cos";
  return (
    <div className="shell-topbar-actions">
      {demo && onToggleDemo ? (
        <DemoToggle mode={demoMode} onToggle={onToggleDemo} />
      ) : null}
      {showContext ? (
        <button
          type="button"
          className="shell-icon-button shell-topbar-context"
          aria-label="Toggle thread context"
          onClick={() => api.toggleContext()}
        >
          {PanelIcon}
        </button>
      ) : null}
    </div>
  );
}

export function Topbar({
  state,
  api,
  demo,
  demoMode,
  onToggleDemo,
}: {
  state: ShellState;
  api: ShellApi;
  demo: boolean;
  demoMode: "principal" | "member";
  onToggleDemo?: () => void;
}) {
  const threads = state.home?.threads ?? [];
  const title = threadTitle(state, threads);
  return (
    <header className="shell-topbar">
      <button
        type="button"
        className="shell-icon-button shell-menu-toggle"
        aria-label="Toggle sidebar"
        onClick={() => api.toggleSidebar()}
      >
        {MenuIcon}
      </button>
      <div className="shell-topbar-title">
        {state.activeNav === "cos" ? (
          <span className="shell-topbar-cos">{SparkIcon}</span>
        ) : null}
        <span>{title}</span>
        {state.snapshot?.thread.readOnly ? (
          <span className="shell-topbar-readonly">Read-only</span>
        ) : null}
      </div>
      <TopbarActions
        state={state}
        api={api}
        demo={demo}
        demoMode={demoMode}
        onToggleDemo={onToggleDemo}
      />
    </header>
  );
}
