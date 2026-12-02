"use client";

import { MoonIcon, SunIcon } from "@pongpakbn/icons";
import { IconButton } from "@pongpakbn/ui";
import { useCallback, useSyncExternalStore } from "react";

import { useTheme } from "@/components/providers/theme-provider";

// media query, hydration-safe (server snapshot = false)
function useMediaQuery(query: string) {
  const subscribe = useCallback((onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/**
 * Switch between light and dark: the app's only theme control, in the sidebar footer from lg up and the panel header below lg. Until it is
 * used the theme follows the system; a click sets light or dark explicitly.
 */
export function ThemeButton() {
  const { preference, setPreference } = useTheme();
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  const dark = preference === "dark" || (preference === "system" && systemDark);
  return (
    <IconButton
      label={dark ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}
      icon={dark ? <SunIcon /> : <MoonIcon />}
      variant="ghost"
      onClick={() => setPreference(dark ? "light" : "dark")}
    />
  );
}
