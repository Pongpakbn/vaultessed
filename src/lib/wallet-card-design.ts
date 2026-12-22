"use client";

import { useCallback, useSyncExternalStore } from "react";
import darkTokens from "@pongpakbn/tokens/json/default.dark.json";
import type { CardAccentSlot } from "./wallet";

// Each card picks one of each. Shared catalogues: new options belong here. A card's own image lives in wallet-card-images.
export const CARD_TONES = [
  { id: "blue", label: "Blue", slot: 1 },
  { id: "violet", label: "Purple", slot: 5 },
  { id: "amber", label: "Amber", slot: 3 },
  { id: "green", label: "Green", slot: 2 },
  { id: "red", label: "Red", slot: 4 },
  { id: "slate", label: "Charcoal", slot: 6 },
] as const;
export const CARD_PATTERNS = [
  { id: "arcs", label: "Energy lines" },
  { id: "halo", label: "Rings" },
  { id: "rays", label: "Burst" },
  { id: "facets", label: "Armor facets" },
  { id: "hex", label: "Honeycomb" },
  { id: "stripes", label: "Diagonal stripes" },
  { id: "contour", label: "Contours" },
  { id: "stars", label: "Constellation" },
  { id: "none", label: "Plain" },
] as const;

export type CardTone = typeof CARD_TONES[number]["id"];
export type CardPattern = typeof CARD_PATTERNS[number]["id"];
/** A preset tone, or "custom" with the person's own `color` (#rrggbb). */
export type WalletCardDesign = { tone: CardTone | "custom"; pattern: CardPattern; color?: string };
export type WalletCardDesigns = Record<string, Partial<WalletCardDesign>>;
export const CARD_DESIGNS_STORAGE_KEY = "vaultessed:wallet-card-designs";

/** The collection as designed; an account that has chosen nothing takes the next one, so new cards differ. */
export const CARD_PRESETS: readonly WalletCardDesign[] = [
  { tone: "blue", pattern: "arcs" },
  { tone: "violet", pattern: "halo" },
  { tone: "amber", pattern: "rays" },
  { tone: "green", pattern: "facets" },
  { tone: "red", pattern: "stripes" },
  { tone: "slate", pattern: "stars" },
  { tone: "green", pattern: "contour" },
  { tone: "blue", pattern: "hex" },
];
export const ALL_ACCOUNTS_DESIGN: WalletCardDesign = { tone: "slate", pattern: "facets" };

export const presetDesign = (index: number): WalletCardDesign => CARD_PRESETS[Math.max(0, index) % CARD_PRESETS.length];

export function resolveCardDesigns(stored: string | null): WalletCardDesigns {
  let parsed: unknown;
  try { parsed = JSON.parse(stored ?? "null"); } catch { return {}; }
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as WalletCardDesigns : {};
}

/** One card's look: every saved choice that still exists, the fallback for the rest. */
export function cardDesign(designs: WalletCardDesigns, cardId: string, fallback: WalletCardDesign): WalletCardDesign {
  const saved = (Object.hasOwn(designs, cardId) ? designs[cardId] : null) ?? {};
  const pattern = CARD_PATTERNS.find(option => option.id === saved.pattern)?.id ?? fallback.pattern;
  // A saved custom colour is kept even under a preset tone (an older choice), so nothing the person picked is lost.
  const color = isCardColor(saved.color) ? { color: saved.color.toLowerCase() } : {};
  if (saved.tone === "custom" && isCardColor(saved.color)) return { tone: "custom", pattern, ...color };
  return { tone: CARD_TONES.find(option => option.id === saved.tone)?.id ?? (fallback.tone === "custom" ? CARD_PRESETS[0].tone : fallback.tone), pattern, ...color };
}

export const isCardColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** The token slot of a preset tone; null for a custom colour, which is set as --wallet-accent directly (cardColor). */
export const toneSlot = (tone: WalletCardDesign["tone"]): CardAccentSlot | null => CARD_TONES.find(option => option.id === tone)?.slot ?? null;

/** Fallback for a missing or broken colour. */
export const DEFAULT_CARD_COLOR = "#60a5fa";

/** A preset tone's colour as the card face draws it (the card is always on the dark tokens), as #rrggbb. */
export function presetColor(tone: CardTone): string {
  const value: unknown = (darkTokens as Record<string, unknown>)[`color.chart.categorical.${toneSlot(tone)}`];
  return isCardColor(value) ? value.toLowerCase() : DEFAULT_CARD_COLOR;
}

/** The colour the picker shows for a card: its own, or its preset's. */
export const designColor = (design: WalletCardDesign): string => design.tone === "custom" ? (design.color ?? DEFAULT_CARD_COLOR) : presetColor(design.tone);

const channel = (value: number) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const rgbOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
// Rounded down, so rounding never lifts a colour back over the limit.
const toHex = (rgb: number[]) => `#${rgb.map(v => Math.floor(v).toString(16).padStart(2, "0")).join("")}`;

// Card text was checked against the preset accents, so a custom colour is kept no brighter than the brightest of them.
const MAX_ACCENT_LUMINANCE = Math.max(...CARD_TONES.map(option => luminance(rgbOf(presetColor(option.id)))));

/** The custom colour as the card draws it: the same hue, darkened only as far as needed to stay within the presets' brightness. */
export function cardColor(design: WalletCardDesign): string | null {
  if (design.tone !== "custom" || !isCardColor(design.color)) return null;
  const rgb = rgbOf(design.color);
  if (luminance(rgb) <= MAX_ACCENT_LUMINANCE) return design.color.toLowerCase();
  let low = 0, high = 1;
  for (let step = 0; step < 20; step++) {
    const mid = (low + high) / 2;
    if (luminance(rgb.map(v => v * mid)) <= MAX_ACCENT_LUMINANCE) low = mid; else high = mid;
  }
  return toHex(rgb.map(v => v * low));
}

/** Relative luminance of a #rrggbb colour (exported for tests). */
export const colorLuminance = (hex: string) => luminance(rgbOf(hex));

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
