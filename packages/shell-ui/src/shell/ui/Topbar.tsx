import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import { SparklesIcon } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { shell } from "../shell";

type ShellState = StateOf<typeof shell, "root">;

export function Topbar({ state }: { state: ShellState }) {
  const workspaceName = state.home?.workspace.name ?? "Shell";
  return (
    <header className="shell-topbar">
      <SidebarTrigger
        className="shell-menu-toggle"
        aria-label="Toggle sidebar"
        title="Toggle sidebar"
      />
      <div className="shell-topbar-title">
        {state.activeNav === "cos" ? (
          <span className="shell-topbar-cos">
            <SparklesIcon size={14} aria-hidden="true" />
          </span>
        ) : null}
        <span>{workspaceName}</span>
        {state.home?.role === "member" ? (
          <span className="shell-topbar-readonly">Member</span>
        ) : null}
        {state.snapshot?.thread.readOnly ? (
          <span className="shell-topbar-readonly">Read-only</span>
        ) : null}
      </div>
    </header>
  );
}
