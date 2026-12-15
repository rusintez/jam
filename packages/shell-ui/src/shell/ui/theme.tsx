import * as React from "react";
import {
  parseThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  type IResolvedTheme,
  type IThemePreference,
} from "../engine/theme";

type IThemeContext = {
  preference: IThemePreference;
  resolved: IResolvedTheme;
  setPreference: (preference: IThemePreference) => void;
};

const ThemeContext = React.createContext<IThemeContext | null>(null);

const readStoredPreference = (): IThemePreference => {
  try {
    return parseThemePreference(
      globalThis.localStorage?.getItem(THEME_STORAGE_KEY),
    );
  } catch {
    return "system";
  }
};

const systemPrefersDark = () => {
  if (typeof globalThis.matchMedia !== "function") return false;
  return globalThis.matchMedia("(prefers-color-scheme: dark)").matches;
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] =
    React.useState<IThemePreference>(readStoredPreference);
  const [systemDark, setSystemDark] = React.useState(systemPrefersDark);
  const resolved = resolveTheme(preference, systemDark);

  React.useEffect(() => {
    if (typeof globalThis.matchMedia !== "function") return;
    const media = globalThis.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
    try {
      globalThis.localStorage?.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Storage can be unavailable in private or embedded contexts.
    }
  }, [preference, resolved]);

  const value = React.useMemo<IThemeContext>(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved],
  );
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export const useShellTheme = (): IThemeContext => {
  const context = React.useContext(ThemeContext);
  if (!context)
    throw new Error("useShellTheme must render inside ThemeProvider");
  return context;
};
