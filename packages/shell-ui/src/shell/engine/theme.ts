export type IThemePreference = "light" | "dark" | "system";
export type IResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "shell-theme";

export const parseThemePreference = (
  value: string | null | undefined,
): IThemePreference =>
  value === "light" || value === "dark" || value === "system"
    ? value
    : "system";

export const resolveTheme = (
  preference: IThemePreference,
  systemPrefersDark: boolean,
): IResolvedTheme => {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
};

export const themeLabel = (preference: IThemePreference) => {
  if (preference === "light") return "Light";
  if (preference === "dark") return "Dark";
  return "System";
};
