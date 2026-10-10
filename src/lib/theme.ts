export const THEME_PREFERENCES = ["light", "dark", "system"] as const;

export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const THEME_COOKIE = "theme";

export function parseThemePreference(value: string | undefined): ThemePreference {
  return THEME_PREFERENCES.find((preference) => preference === value) ?? "system";
}

/** Class for <html>. "system" sets none, so globals.css falls back to the OS setting. */
export function themeClass(preference: ThemePreference): string {
  return preference === "system" ? "" : preference;
}
