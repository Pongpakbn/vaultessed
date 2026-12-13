"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { CardAccentSlot } from "./wallet";

// Each card picks one of each. Shared catalogues: new options belong here.
export const CARD_CHARACTERS = [
  // Every character has one pose of its own: half stand at an angle, half face straight on.
  { id: "dot", label: "Dot" },
  { id: "bruno", label: "Bruno" },
  { id: "remy", label: "Remy" },
  { id: "mei", label: "Mei" },
  { id: "jett", label: "Jett" },
  { id: "vesper", label: "Vesper" },
  { id: "zara", label: "Zara" },
  { id: "quill", label: "Quill" },
  { id: "none", label: "ไม่ใส่ตัวละคร" },
] as const;
export const CARD_TONES = [
  { id: "blue", label: "น้ำเงิน", slot: 1 },
  { id: "violet", label: "ม่วง", slot: 5 },
  { id: "amber", label: "ส้มทอง", slot: 3 },
  { id: "green", label: "เขียว", slot: 2 },
  { id: "red", label: "แดง", slot: 4 },
  { id: "slate", label: "เทาเข้ม", slot: 6 },
] as const;
export const CARD_PATTERNS = [
  { id: "arcs", label: "เส้นพลัง" },
  { id: "halo", label: "วงแหวน" },
  { id: "rays", label: "รัศมี" },
  { id: "facets", label: "เหลี่ยมเกราะ" },
  { id: "hex", label: "รังผึ้ง" },
  { id: "stripes", label: "แถบเฉียง" },
  { id: "contour", label: "เส้นชั้น" },
  { id: "stars", label: "หมู่ดาว" },
  { id: "none", label: "พื้นเรียบ" },
] as const;

export type CardCharacter = typeof CARD_CHARACTERS[number]["id"];
export type CardTone = typeof CARD_TONES[number]["id"];
export type CardPattern = typeof CARD_PATTERNS[number]["id"];
export type WalletCardDesign = { character: CardCharacter; tone: CardTone; pattern: CardPattern };
export type WalletCardDesigns = Record<string, Partial<WalletCardDesign>>;
export const CARD_DESIGNS_STORAGE_KEY = "vaultessed:wallet-card-designs";

/** The collection as designed; an account that has chosen nothing takes the next one, so new cards differ. */
export const CARD_PRESETS: readonly WalletCardDesign[] = [
  { character: "dot", tone: "blue", pattern: "arcs" },
  { character: "bruno", tone: "violet", pattern: "halo" },
  { character: "remy", tone: "amber", pattern: "rays" },
  { character: "mei", tone: "green", pattern: "facets" },
  { character: "jett", tone: "red", pattern: "stripes" },
  { character: "vesper", tone: "slate", pattern: "stars" },
  { character: "zara", tone: "green", pattern: "contour" },
  { character: "quill", tone: "blue", pattern: "hex" },
];
export const ALL_ACCOUNTS_DESIGN: WalletCardDesign = { character: "none", tone: "slate", pattern: "facets" };

export const presetDesign = (index: number): WalletCardDesign => CARD_PRESETS[Math.max(0, index) % CARD_PRESETS.length];

export function resolveCardDesigns(stored: string | null): WalletCardDesigns {
  let parsed: unknown;
  try { parsed = JSON.parse(stored ?? "null"); } catch { return {}; }
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as WalletCardDesigns : {};
}

/** One card's look: every saved choice that still exists, the fallback for the rest. */
export function cardDesign(designs: WalletCardDesigns, cardId: string, fallback: WalletCardDesign): WalletCardDesign {
  const saved = (Object.hasOwn(designs, cardId) ? designs[cardId] : null) ?? {};
  return {
    character: CARD_CHARACTERS.find(option => option.id === saved.character)?.id ?? fallback.character,
    tone: CARD_TONES.find(option => option.id === saved.tone)?.id ?? fallback.tone,
    pattern: CARD_PATTERNS.find(option => option.id === saved.pattern)?.id ?? fallback.pattern,
  };
}

export const toneSlot = (tone: CardTone): CardAccentSlot => CARD_TONES.find(option => option.id === tone)!.slot;
/** The character's drawing, or null when the card carries none. */
export const characterImage = (character: CardCharacter): string | null => character === "none" ? null : `/card-characters/${character}.webp`;

const listeners = new Set<() => void>();
let memory: string | null = null;
const read = () => { try { return window.localStorage.getItem(CARD_DESIGNS_STORAGE_KEY); } catch { return memory; } };
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === CARD_DESIGNS_STORAGE_KEY || event.key === null) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

/** Saved on this device only. */
export function useWalletCardDesigns(): [WalletCardDesigns, (cardId: string, patch: Partial<WalletCardDesign>) => void] {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const update = useCallback((cardId: string, patch: Partial<WalletCardDesign>) => {
    const designs = resolveCardDesigns(read());
    memory = JSON.stringify({ ...designs, [cardId]: { ...designs[cardId], ...patch } });
    try { window.localStorage.setItem(CARD_DESIGNS_STORAGE_KEY, memory); } catch { /* keep this visit's choice in memory */ }
    listeners.forEach(listener => listener());
  }, []);
  return [resolveCardDesigns(stored), update];
}
