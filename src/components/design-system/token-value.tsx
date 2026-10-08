"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Prints a CSS custom property's live value as resolved on :root. */
export function TokenValue({ name }: { name: string }) {
  const value = useSyncExternalStore(
    subscribe,
    () => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
    () => ""
  );
  return <span className="font-mono tabular-nums">{value || " "}</span>;
}
