import * as React from "react";
import type { StateOf } from "@ui-sdk/core";
import { SparklesIcon } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { shell } from "../shell";

type ShellState = StateOf<typeof shell, "root">;

function TopbarTitle({ state }: { state: ShellState }) {
  if (state.activeNav === "inbox") {
    return <h1 className="shell-inbox-title">Inbox</h1>;
  }
  return <span>{state.home?.workspace.name ?? "Shell"}</span>;
}

function TopbarIcon({ nav }: { nav: ShellState["activeNav"] }) {
  if (nav !== "cos") return null;
  return (
    <span className="shell-topbar-cos">
      <SparklesIcon size={14} aria-hidden="true" />
    </span>
  );
}

function TopbarBadges({ state }: { state: ShellState }) {
  return (
    <>
      {state.home?.role === "member" ? (
        <span className="shell-topbar-readonly">Member</span>
      ) : null}
      {state.snapshot?.thread.readOnly ? (
        <span className="shell-topbar-readonly">Read-only</span>
      ) : null}
    </>
  );
}

export function Topbar({ state }: { state: ShellState }) {
  return (
    <header className="shell-topbar">
      <SidebarTrigger
        className="shell-menu-toggle"
        aria-label="Toggle sidebar"
        title="Toggle sidebar"
      />
      <div className="shell-topbar-title">
        <TopbarIcon nav={state.activeNav} />
        <TopbarTitle state={state} />
        <TopbarBadges state={state} />
      </div>
    </header>
  );
}
