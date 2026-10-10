"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

import { THEME_COOKIE, themeClass, type ThemePreference } from "@/lib/theme";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

type ThemeContextValue = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** The root layout renders <html> with the cookie's class; this keeps both in step after a change. */
export function ThemeProvider({
  initialPreference,
  children,
}: {
  initialPreference: ThemePreference;
  children: ReactNode;
}) {
  const [preference, setPreferenceState] = useState(initialPreference);

  function setPreference(next: ThemePreference) {
    const root = document.documentElement;
    // Without this, every transition-colors element fades on its own
    // timing and the page repaints in patches.
    root.classList.add("theme-switching");
    root.classList.remove("light", "dark");
    const nextClass = themeClass(next);
    if (nextClass) root.classList.add(nextClass);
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
