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
      <MenuTrigger
        className="shell-icon-button shell-theme-trigger"
        aria-label="Appearance"
        title="Appearance"
      >
        {current?.icon ?? <MonitorIcon size={15} />}
      </MenuTrigger>
      <MenuContent
        className="shell-popup shell-theme-menu"
        align="end"
        sideOffset={8}
        collisionPadding={10}
      >
        <MenuGroup>
          <MenuGroupLabel className="shell-menu-label">
            Appearance
          </MenuGroupLabel>
          {THEME_OPTIONS.map(option => (
            <MenuItem
              key={option.value}
              value={option.value}
              className="shell-menu-item"
            >
              <MenuItemIcon>{option.icon}</MenuItemIcon>
              {option.label}
              {preference === option.value ? (
                <CheckIcon
                  className="shell-menu-check"
                  size={14}
                  aria-hidden="true"
                />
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
      title="Switch fixture preview role"
    >
      <span>Preview</span>
      <strong>{mode === "principal" ? "Principal" : "Teammate"}</strong>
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
  return (
    <header className="shell-topbar">
      <Tooltip>
        <TooltipTrigger
          className="shell-icon-button shell-menu-toggle"
          aria-label="Toggle sidebar"
          onClick={() => api.toggleSidebar()}
        >
          <MenuIcon size={16} />
        </TooltipTrigger>
        <TooltipContent className="shell-tooltip" side="bottom">
          Sidebar
        </TooltipContent>
      </Tooltip>
      <div className="shell-topbar-title">
        {state.activeNav === "cos" ? (
          <span className="shell-topbar-cos">
            <SparklesIcon size={14} aria-hidden="true" />
          </span>
        ) : null}
        <span>{workspaceName}</span>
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
