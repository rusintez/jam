import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import {
  CheckIcon,
  MenuIcon,
  MonitorIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
} from "lucide-react";
import { shell } from "../shell";
import { parseThemePreference } from "../engine/theme";
import { useShellTheme } from "./theme";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: <SunIcon size={14} /> },
  { value: "dark", label: "Dark", icon: <MoonIcon size={14} /> },
  { value: "system", label: "System", icon: <MonitorIcon size={14} /> },
] as const;

function ThemeMenu() {
  const { preference, setPreference } = useShellTheme();
  const current = THEME_OPTIONS.find(option => option.value === preference);
  return (
    <Menu
      onAction={value => setPreference(parseThemePreference(String(value)))}
    >
      <MenuTrigger className="shell-theme-trigger" aria-label="Appearance">
        {current?.icon ?? <MonitorIcon size={15} />}
      </MenuTrigger>
      <MenuContent align="end" sideOffset={8} collisionPadding={10}>
        <MenuGroup>
          <MenuGroupLabel>Appearance</MenuGroupLabel>
          {THEME_OPTIONS.map(option => (
            <MenuItem key={option.value} value={option.value}>
              <MenuItemIcon>{option.icon}</MenuItemIcon>
              {option.label}
              {preference === option.value ? (
                <CheckIcon size={14} aria-hidden="true" />
              ) : null}
            </MenuItem>
          ))}
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}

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
      <div className="shell-topbar-actions">
        <ThemeMenu />
      </div>
    </header>
  );
}
