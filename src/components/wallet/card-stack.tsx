"use client";

import { useEffect, useRef } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";

import { ChevronLeftIcon, ChevronRightIcon } from "@pongpakbn/icons";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CardAccentSlot } from "@/lib/wallet";
import type { CardStyle } from "@/lib/wallet-card-style";
import { designAccentSlot, type WalletCardDesign } from "@/lib/wallet-card-design";
import styles from "./card-stack.module.css";

export type StackItem = { id: string; label: string; accentSlot?: CardAccentSlot; subtitle?: string; face: (style: { className: string; style: React.CSSProperties }) => ReactNode };

const SLOT_CLASS: Record<CardAccentSlot, string> = { 1: "wallet-card-slot-1", 2: "wallet-card-slot-2", 3: "wallet-card-slot-3", 4: "wallet-card-slot-4", 5: "wallet-card-slot-5", 6: "wallet-card-slot-6" };

/** The selected card stays centred; neighbours sit on either side on the same horizontal rail. */
export function stackPosition(depth: number): { transform: string; opacity: number; zIndex: number } {
  const distance = Math.abs(depth);
  return {
    transform: `translateX(${depth * 94}%) scale(${depth === 0 ? 1 : 0.9}) rotate(${Math.sign(depth) * 4}deg)`,
    opacity: distance > 1 ? 0 : depth === 0 ? 1 : 0.72,
    zIndex: Math.max(0, 20 - distance),
  };
}

/** Trackpads can scroll horizontally; a mouse's vertical wheel moves along the same rail. */
export function cardWheelDelta(deltaX: number, deltaY: number): number {
  return Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
}

const WHEEL_STEP = 40;
const WHEEL_PAUSE = 360;

/**
 * One horizontal rail controlled by the wheel, keyboard, swipe, arrows or account picker.
 */
export function CardStack({ items, selectedId, onSelect, cardStyle, design }: { items: StackItem[]; selectedId: string; onSelect: (id: string) => void; cardStyle: CardStyle; design: WalletCardDesign }) {
  const index = Math.max(0, items.findIndex(item => item.id === selectedId));
  const go = (to: number) => { const next = items[Math.min(items.length - 1, Math.max(0, to))]; if (next && next.id !== selectedId) onSelect(next.id); };
  const area = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const latest = useRef({ index, go });
  useEffect(() => { latest.current = { index, go }; });

  // A wheel step moves one card; at either end the page scrolls as usual.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let travel = 0, last = 0;
    const onWheel = (event: WheelEvent) => {
      const { index: current, go: step } = latest.current;
      if (event.ctrlKey) return;
      const delta = cardWheelDelta(event.deltaX, event.deltaY) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientWidth : 1);
      const dir = Math.sign(delta);
      if (!dir || (dir < 0 && current === 0) || (dir > 0 && current === items.length - 1)) { travel = 0; return; }
      event.preventDefault();
      const now = Date.now();
      // Consume the tail of a flick without letting its momentum skip several cards.
      if (now - last <= WHEEL_PAUSE) { last = now; travel = 0; return; }
      if (Math.sign(travel) !== dir) travel = 0;
      travel += delta;
      if (Math.abs(travel) >= WHEEL_STEP && now - last > WHEEL_PAUSE) { step(current + Math.sign(travel)); travel = 0; last = now; }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [items.length]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    swiped.current = false;
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
      swiped.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    gesture.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) go(index - Math.sign(dx));
  };

  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-3">
      <p className="text-body-sm text-text-secondary">สกอลหรือปัด เพื่อเลื่อนดูบัตร</p>
      <div className="flex items-center gap-1">
        <Button type="button" size="icon-sm" variant="outline" aria-label="บัตรก่อนหน้า" disabled={index <= 0} onClick={() => go(index - 1)}><ChevronLeftIcon className="size-4" aria-hidden="true" /></Button>
        <p className="min-w-12 text-center text-sm tabular-nums text-text-secondary" aria-live="polite">{index + 1} / {items.length}</p>
        <Button type="button" size="icon-sm" variant="outline" aria-label="บัตรถัดไป" disabled={index >= items.length - 1} onClick={() => go(index + 1)}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button>
      </div>
    </div>

    <div ref={area} role="region" aria-roledescription="carousel" aria-label="บัตรของคุณ" tabIndex={0} onKeyDown={onKeyDown}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { gesture.current = null; }}
      onClickCapture={event => { if (swiped.current) { event.preventDefault(); event.stopPropagation(); swiped.current = false; } }}
      className={cn(styles.stage, "wds-focus-ring")}>
      <div className={styles.frame}>
        {items.map((item, i) => {
          const depth = i - index, front = depth === 0, hidden = Math.abs(depth) > 1;
          const { transform, opacity, zIndex } = stackPosition(depth);
          const face = item.face({ className: "aspect-auto h-full", style: {} });
          return <div key={item.id} aria-hidden={hidden || undefined} data-card-position={front ? "center" : depth < 0 ? "left" : "right"} style={{ transform, opacity, zIndex, pointerEvents: hidden ? "none" : undefined }}
            className={cn("absolute inset-0", styles.slide)}>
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
          <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", cardStyle === "color" ? `${SLOT_CLASS[designAccentSlot(design.tone, item.accentSlot ?? 6)]} wallet-accent-dot` : "bg-current")} />
          {item.label}
        </button>;
      })}
    </div>

  </div>;
}
