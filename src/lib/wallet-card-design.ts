"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { CardAccentSlot } from "./wallet";

// Shared catalogues: new options belong here, never in account-specific branches.
export const CARD_TONES = [
  { id: "auto", label: "แยกสีแต่ละใบ", slot: null },
  { id: "sky", label: "ฟ้า", slot: 1 },
  { id: "mint", label: "เขียว", slot: 2 },
  { id: "amber", label: "ส้ม", slot: 3 },
  { id: "violet", label: "ม่วง", slot: 5 },
  { id: "rose", label: "กุหลาบ", slot: 4 },
  { id: "slate", label: "เทา", slot: 6 },
] as const;
export const CARD_PATTERNS = [
  { id: "patches", label: "ปื้นสี" },
  { id: "waves", label: "คลื่น" },
  { id: "dots", label: "จุด" },
  { id: "grid", label: "ตาราง" },
  { id: "none", label: "พื้นเรียบ" },
] as const;
export const CARD_ARTWORKS = [
  { id: "leaf", label: "ใบไม้", category: "ธรรมชาติ" },
  { id: "spark", label: "ประกาย", category: "ธรรมชาติ" },
  { id: "orbit", label: "วงโคจร", category: "ธรรมชาติ" },
  { id: "notes", label: "สมุดโน้ต", category: "การเงินและชีวิตประจำวัน" },
  { id: "savings", label: "เก็บออม", category: "การเงินและชีวิตประจำวัน" },
  { id: "cat", label: "แมว", category: "เพื่อนตัวเล็ก" },
  { id: "yarn", label: "แมวกับไหมพรม", category: "เพื่อนตัวเล็ก" },
  { id: "none", label: "ไม่ใส่รูป", category: "พื้นเรียบ" },
] as const;

export type CardTone = typeof CARD_TONES[number]["id"];
export type CardPattern = typeof CARD_PATTERNS[number]["id"];
export type CardArtwork = typeof CARD_ARTWORKS[number]["id"];
export type WalletCardDesign = { tone: CardTone; pattern: CardPattern; artwork: CardArtwork };
export const DEFAULT_CARD_DESIGN: WalletCardDesign = { tone: "auto", pattern: "patches", artwork: "leaf" };
export const CARD_DESIGN_STORAGE_KEY = "vaultessed:wallet-card-design";

export function resolveCardDesign(stored: string | null): WalletCardDesign {
  let parsed: unknown;
  try { parsed = JSON.parse(stored ?? "null"); } catch { return { ...DEFAULT_CARD_DESIGN }; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ...DEFAULT_CARD_DESIGN };
  const value = parsed as Record<string, unknown>;
  return {
    tone: CARD_TONES.find(option => option.id === value.tone)?.id ?? DEFAULT_CARD_DESIGN.tone,
    pattern: CARD_PATTERNS.find(option => option.id === value.pattern)?.id ?? DEFAULT_CARD_DESIGN.pattern,
    artwork: CARD_ARTWORKS.find(option => option.id === value.artwork)?.id ?? DEFAULT_CARD_DESIGN.artwork,
  };
}

export function designAccentSlot(tone: CardTone, accountSlot: CardAccentSlot): CardAccentSlot {
  return CARD_TONES.find(option => option.id === tone)?.slot ?? accountSlot;
}

const listeners = new Set<() => void>();
let memory: string | null = null;
const read = () => { try { return window.localStorage.getItem(CARD_DESIGN_STORAGE_KEY); } catch { return memory; } };
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === CARD_DESIGN_STORAGE_KEY || event.key === null) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export function useWalletCardDesign(): [WalletCardDesign, (patch: Partial<WalletCardDesign>) => void] {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const update = useCallback((patch: Partial<WalletCardDesign>) => {
    memory = JSON.stringify(resolveCardDesign(JSON.stringify({ ...resolveCardDesign(read()), ...patch })));
    try { window.localStorage.setItem(CARD_DESIGN_STORAGE_KEY, memory); } catch { /* keep this visit's choice in memory */ }
    listeners.forEach(listener => listener());
  }, []);
  return [resolveCardDesign(stored), update];
}
