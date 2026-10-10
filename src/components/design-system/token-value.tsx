"use client";

import { useSyncExternalStore } from "react";

/** Re-reads on a theme class change or an OS light/dark switch. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    scheme.removeEventListener("change", onChange);
  };
}

/** Prints a CSS custom property's live value as resolved on :root. */
export function TokenValue({ name }: { name: string }) {
  const value = useSyncExternalStore(
    subscribe,
    () => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    () => ""
  );
  return <span className="font-mono tabular-nums">{value || " "}</span>;
}
