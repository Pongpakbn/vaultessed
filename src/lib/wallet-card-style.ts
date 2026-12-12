"use client";

import { useCallback, useSyncExternalStore } from "react";

/** How the wallet cards are painted. Kept on this device only. */
export type CardStyle = "color" | "light" | "dark";

export const CARD_STYLES: { id: CardStyle; label: string }[] = [
  { id: "color", label: "พื้นสี" },
  { id: "light", label: "พื้นขาว" },
  { id: "dark", label: "พื้นเข้ม" },
];

export const CARD_STYLE_STORAGE_KEY = "vaultessed:wallet-card-style";

export const resolveCardStyle = (stored: string | null): CardStyle => CARD_STYLES.find(style => style.id === stored)?.id ?? "color";

const listeners = new Set<() => void>();
let memory: string | null = null;

const read = () => { try { return window.localStorage.getItem(CARD_STYLE_STORAGE_KEY); } catch { return memory; } };
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === CARD_STYLE_STORAGE_KEY || event.key === null) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export function useCardStyle(): [CardStyle, (style: CardStyle) => void] {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const set = useCallback((style: CardStyle) => {
    memory = style;
    try { window.localStorage.setItem(CARD_STYLE_STORAGE_KEY, style); } catch { /* blocked storage: keep it for this visit */ }
    listeners.forEach(listener => listener());
  }, []);
  return [resolveCardStyle(stored), set];
}
