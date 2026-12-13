import * as React from "react";
import { DocsAccount } from "./account";
import { MoonIcon, PlusIcon, SunIcon } from "./icons";
import { Notifications } from "./notifications";
import type { DocsUser, Theme } from "./types";

export function DocsToolbar({
  user,
  theme,
  onToggleTheme,
  onCreate,
}: {
  user: DocsUser;
  theme: Theme;
  onToggleTheme: () => void;
  onCreate: () => void;
}) {
  return (
    <header className="docs-toolbar">
      <button
        type="button"
        className="docs-icon-button"
        onClick={onCreate}
        aria-label="New board"
        title="New board"
      >
        {PlusIcon}
      </button>
      <button
        type="button"
        className="docs-icon-button"
        onClick={onToggleTheme}
        aria-label={theme === "dark" ? "Use light mode" : "Use dark mode"}
        title={theme === "dark" ? "Use light mode" : "Use dark mode"}
      >
        {theme === "dark" ? SunIcon : MoonIcon}
      </button>
      <Notifications />
      <span className="docs-tool-divider" aria-hidden="true" />
      <DocsAccount user={user} />
    </header>
  );
}
