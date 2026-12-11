"use client";

import { useEffect, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { ChevronLeftIcon, ChevronRightIcon } from "@pongpakbn/icons";

import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { cn } from "@/lib/utils";
import type { CardAccentSlot } from "@/lib/wallet";
import { CARD_STYLES, type CardStyle } from "@/lib/wallet-card-style";

export type StackItem = { id: string; label: string; accentSlot?: CardAccentSlot; subtitle?: string; face: (style: { className: string; style: React.CSSProperties }) => ReactNode };

const SLOT_CLASS: Record<CardAccentSlot, string> = { 1: "wallet-card-slot-1", 2: "wallet-card-slot-2", 3: "wallet-card-slot-3", 4: "wallet-card-slot-4", 5: "wallet-card-slot-5", 6: "wallet-card-slot-6" };
const PEEK = 16; // px each card behind shows below the one in front
const VISIBLE_BEHIND = 3;

/**
 * Where one card sits, by its distance `depth` from the chosen one. The chosen card is in front at full size,
 * the next ones sit behind it, a little lower and smaller, so their edges peek out below. A card already
 * passed lifts up and fades away; going back brings it down again.
 */
export function stackPosition(depth: number): { transform: string; opacity: number; zIndex: number } {
  if (depth < 0) return { transform: "translateY(-48px) scale(1.04)", opacity: 0, zIndex: 40 };
  const level = Math.min(depth, VISIBLE_BEHIND);
  return { transform: `translateY(${level * PEEK}px) scale(${1 - level * 0.06})`, opacity: depth > VISIBLE_BEHIND ? 0 : 1, zIndex: 30 - depth };
}

const WHEEL_STEP = 40; // wheel travel that counts as one step
const WHEEL_PAUSE = 320; // ms between steps so one flick moves one card

/**
 * Cards stacked like a deck: one card in front, the rest behind it. Scroll over the stack (wheel, arrow keys)
 * and the front card lifts away while the next one moves forward, one card per step.
 */
export function CardStack({ items, selectedId, onSelect, cardStyle, onCardStyle }: { items: StackItem[]; selectedId: string; onSelect: (id: string) => void; cardStyle: CardStyle; onCardStyle: (style: CardStyle) => void }) {
  const index = Math.max(0, items.findIndex(item => item.id === selectedId));
  const go = (to: number) => { const next = items[Math.min(items.length - 1, Math.max(0, to))]; if (next && next.id !== selectedId) onSelect(next.id); };
  const area = useRef<HTMLDivElement>(null);
  const latest = useRef({ index, go });
  useEffect(() => { latest.current = { index, go }; });

  // A wheel step moves one card; at either end the page scrolls as usual.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let travel = 0, last = 0;
    const onWheel = (event: WheelEvent) => {
      const { index: current, go: step } = latest.current;
      const dir = Math.sign(event.deltaY);
      if (!dir || (dir < 0 && current === 0) || (dir > 0 && current === items.length - 1)) { travel = 0; return; }
      event.preventDefault();
      travel += event.deltaY;
      const now = Date.now();
      if (Math.abs(travel) >= WHEEL_STEP && now - last > WHEEL_PAUSE) { step(current + Math.sign(travel)); travel = 0; last = now; }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [items.length]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
  };

  // Constant so the deck box and the pills below never move when the selection changes.
  const deckPad = Math.min(Math.max(items.length - 1, 0), VISIBLE_BEHIND) * PEEK;

  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-text-secondary">เลื่อนเมาส์หรือคลิกชื่อบัตรด้านล่าง</p>
      <div className="flex items-center gap-1">
        <Button type="button" size="icon-sm" variant="outline" aria-label="บัตรก่อนหน้า" disabled={index <= 0} onClick={() => go(index - 1)}><ChevronLeftIcon className="size-4" aria-hidden="true" /></Button>
        <p className="min-w-12 text-center text-sm tabular-nums text-text-secondary" aria-live="polite">{index + 1} / {items.length}</p>
        <Button type="button" size="icon-sm" variant="outline" aria-label="บัตรถัดไป" disabled={index >= items.length - 1} onClick={() => go(index + 1)}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
      </div>
    </div>

    <div ref={area} role="group" aria-label="บัตรของคุณ" onKeyDown={onKeyDown} className="relative mx-auto w-full max-w-md" style={{ paddingBottom: deckPad }}>
      <div className="relative aspect-[1.586/1]">
        {items.map((item, i) => {
          const depth = i - index, front = depth === 0, hidden = depth < 0 || depth > VISIBLE_BEHIND;
          const { transform, opacity, zIndex } = stackPosition(depth);
          const face = item.face({ className: "aspect-auto h-full", style: {} });
          return <div key={item.id} aria-hidden={hidden || undefined} style={{ transform, opacity, zIndex, pointerEvents: hidden ? "none" : undefined }}
            className="absolute inset-0 origin-bottom transition-all duration-moderate ease-out motion-reduce:transition-none">
            {front ? <div aria-current="true" className="h-full">{face}</div>
              : <button type="button" tabIndex={hidden ? -1 : 0} aria-label={`เลือก ${item.label}`} onClick={() => onSelect(item.id)} className="block h-full w-full rounded-container-md text-left wds-focus-ring">{face}</button>}
          </div>;
        })}
      </div>
    </div>

    <div role="group" aria-label="เลือกบัตร" className="flex flex-wrap justify-center gap-2">
      {items.map(item => {
        const active = item.id === selectedId;
        return <button key={item.id} type="button" aria-pressed={active} onClick={() => onSelect(item.id)}
          className={cn("inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium wds-focus-ring",
            active ? "border-border-strong bg-surface-inverse text-text-inverse" : "border-border-subtle bg-surface-card text-text-secondary hover:bg-background-subtle hover:text-text-primary")}>
          <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", item.accentSlot ? `${SLOT_CLASS[item.accentSlot]} wallet-accent-dot` : "bg-text-secondary")} />
          {item.label}
        </button>;
      })}
    </div>

    <div className="flex flex-wrap items-center justify-center gap-2 border-t pt-3">
      <span className="text-xs text-text-secondary">รูปแบบบัตร</span>
      <SegmentedControl<CardStyle> label="รูปแบบบัตร" value={cardStyle} onChange={onCardStyle} scrollable options={CARD_STYLES.map(style => [style.id, style.label] as const)} />
    </div>
  </div>;
}
