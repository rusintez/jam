import * as React from "react";
import type { Theme } from "./types";

const THEME_KEY = "uikit-board-theme";

const readTheme = (): Theme => {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
};

export function useBoardTheme() {
  const [theme, setTheme] = React.useState<Theme>(readTheme);

  React.useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === THEME_KEY) setTheme(readTheme());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Theme is a local preference.
    }
    setTheme(next);
  };

  return { theme, toggle };
}
