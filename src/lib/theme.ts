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

/** Runs before first paint for "system": copies the OS setting onto <html data-theme>. */
export const SYSTEM_THEME_SCRIPT =
  "(function(){try{var m=document.cookie.match(/(?:^|; )theme=([^;]*)/);var p=m&&m[1];" +
  "if(p!=='light'&&p!=='dark'&&window.matchMedia('(prefers-color-scheme: dark)').matches)" +
  "document.documentElement.setAttribute('data-theme','dark')}catch(e){}})()";
