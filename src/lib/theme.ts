export const THEME_PREFERENCES = ["light", "dark", "system"] as const;

export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const THEME_COOKIE = "theme";

export function parseThemePreference(value: string | undefined): ThemePreference {
  return THEME_PREFERENCES.find((preference) => preference === value) ?? "system";
}

/**
 * Value for <html data-theme>. "system" follows the OS, so it resolves from
 * `systemDark`; the server does not know that, so it renders "light" and the
 * no-flash script in layout.tsx corrects it before first paint.
 */
export function resolveTheme(preference: ThemePreference, systemDark: boolean): "light" | "dark" {
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference;
}

/** Runs before first paint: copies OS dark mode (for "system") and OS high-contrast onto <html>. */
export const SYSTEM_THEME_SCRIPT =
  "(function(){try{var d=document.documentElement;var m=document.cookie.match(/(?:^|; )theme=([^;]*)/);var p=m&&m[1];" +
  "if(p!=='light'&&p!=='dark'&&window.matchMedia('(prefers-color-scheme: dark)').matches)" +
  "d.setAttribute('data-theme','dark');" +
  "if(window.matchMedia('(prefers-contrast: more)').matches)" +
  "d.setAttribute('data-contrast','more')}catch(e){}})()";
