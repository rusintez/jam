import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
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

function DemoToggle({
  mode,
  onToggle,
}: {
  mode: "principal" | "member";
  onToggle: () => void;
}) {
  return (
    <Button
      className="shell-demo-toggle"
      onClick={onToggle}
      title="Switch fixture preview account"
    >
      <span>Preview</span>
      <strong>{mode === "principal" ? "Avery" : "Jordan"}</strong>
      <span className="shell-demo-swap">⇄</span>
    </Button>
  );
}

function TopbarActions({
  demo,
  demoMode,
  onToggleDemo,
}: {
  demo: boolean;
  demoMode: "principal" | "member";
  onToggleDemo?: () => void;
}) {
  return (
    <div className="shell-topbar-actions">
      {demo && onToggleDemo ? (
        <DemoToggle mode={demoMode} onToggle={onToggleDemo} />
      ) : null}
      <ThemeMenu />
    </div>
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
      <TopbarActions
        demo={demo}
        demoMode={demoMode}
        onToggleDemo={onToggleDemo}
      />
    </header>
  );
}
