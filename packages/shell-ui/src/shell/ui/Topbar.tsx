import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { MenuIcon, SparklesIcon } from "lucide-react";
import { shell } from "../shell";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const useSidebarToggle = (api: ShellApi) =>
  React.useCallback(() => {
    const compact =
      typeof globalThis.matchMedia === "function" &&
      globalThis.matchMedia("(max-width: 820px)").matches;
    if (compact) api.toggleSidebar();
    else api.toggleSidebarCollapsed();
  }, [api]);

export function Topbar({ state, api }: { state: ShellState; api: ShellApi }) {
  const workspaceName = state.home?.workspace.name ?? "Shell";
  const toggleSidebar = useSidebarToggle(api);
  return (
    <header className="shell-topbar">
      <Tooltip>
        <TooltipTrigger
          className="shell-menu-toggle"
          aria-label="Toggle sidebar"
          onClick={toggleSidebar}
        >
          <MenuIcon size={16} />
        </TooltipTrigger>
        <TooltipContent side="bottom">Sidebar</TooltipContent>
      </Tooltip>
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
