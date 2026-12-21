"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { THEME_COOKIE, resolveTheme, type ThemePreference } from "@/lib/theme";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;
const DARK_QUERY = "(prefers-color-scheme: dark)";
const CONTRAST_QUERY = "(prefers-contrast: more)";

type ThemeContextValue = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(preference: ThemePreference) {
  const root = document.documentElement;
  const resolved = resolveTheme(preference, window.matchMedia(DARK_QUERY).matches);
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;
}

function applyContrast(more: boolean) {
  const root = document.documentElement;
  if (more) root.setAttribute("data-contrast", "more");
  else root.removeAttribute("data-contrast");
}

/** The root layout renders <html> with the cookie's theme; this keeps both in step after a change. */
export function ThemeProvider({
  initialPreference,
  children,
}: {
  initialPreference: ThemePreference;
  children: ReactNode;
}) {
  const [preference, setPreferenceState] = useState(initialPreference);

  // "system" follows the OS live, and syncs on mount (e.g. after bfcache or if the inline script was skipped).
  useEffect(() => {
    if (preference !== "system") return;
    applyTheme("system");
    const query = window.matchMedia(DARK_QUERY);
    const onChange = () => applyTheme("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [preference]);

  // High-contrast preference follows the OS live so WDS [data-contrast="more"] token sets activate.
  useEffect(() => {
    const query = window.matchMedia(CONTRAST_QUERY);
    applyContrast(query.matches);
    const onChange = () => applyContrast(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  function setPreference(next: ThemePreference) {
    const root = document.documentElement;
    // Without this, every transition-colors element fades on its own
    // timing and the page repaints in patches.
    root.classList.add("theme-switching");
    applyTheme(next);
    root.getBoundingClientRect();
    requestAnimationFrame(() => root.classList.remove("theme-switching"));
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
    setPreferenceState(next);
  }

  return (
    <ThemeContext.Provider value={{ preference, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
