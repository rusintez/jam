import * as React from "react";
import {
  ExitFullscreenIcon,
  FitIcon,
  FullscreenIcon,
  MoonIcon,
  MoreIcon,
  SunIcon,
} from "../../icons/icons";
import { toggleFullscreenMode } from "./hooks";
import type { BoardApi, ViewProps } from "./types";

export function FitButton({ api }: { api: BoardApi }) {
  return (
    <button
      type="button"
      className="board-zoom-fit"
      aria-label="Fit board"
      title="Fit board (⇧1)"
      onClick={() => api.fitAll()}
    >
      {FitIcon}
    </button>
  );
}

export function ThemeButton({ state, api }: Pick<ViewProps, "state" | "api">) {
  const label = state.theme === "dark" ? "Use light mode" : "Use dark mode";
  return (
    <button
      type="button"
      className="board-icon-btn"
      aria-label={label}
      title={label}
      onClick={() => api.toggleTheme()}
    >
      {state.theme === "dark" ? SunIcon : MoonIcon}
    </button>
  );
}

export function FullscreenButton({
  fullscreen,
  canFullscreen,
}: {
  fullscreen: boolean;
  canFullscreen: boolean;
}) {
  if (!canFullscreen) return null;
  return (
    <button
      type="button"
      className="board-icon-btn"
      aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      title={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      onClick={toggleFullscreenMode}
    >
      {fullscreen ? ExitFullscreenIcon : FullscreenIcon}
    </button>
  );
}

export function MoreButton({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="board-icon-btn"
      aria-label="More board actions"
      aria-haspopup="menu"
      aria-expanded={open}
      title="More actions"
      onClick={onToggle}
    >
      {MoreIcon}
    </button>
  );
}
