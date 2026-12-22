"use client";

import { RotateCcwIcon } from "@pongpakbn/icons";
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import styles from "./tilt-card.module.css";

const MAX_TILT = 12;

/** Angles for a pointer at (x, y) on a card: the side under the pointer dips away, the glare follows it. */
export function tiltAt(x: number, y: number, width: number, height: number) {
  const px = Math.min(1, Math.max(0, width ? x / width : 0.5));
  const py = Math.min(1, Math.max(0, height ? y / height : 0.5));
  return { rx: (0.5 - py) * 2 * MAX_TILT, ry: (px - 0.5) * 2 * MAX_TILT, gx: px * 100, gy: py * 100 };
}

export type TiltCardProps = {
  front: ReactNode;
  back?: ReactNode;
  className?: string;
  /** False keeps the same markup mounted but flat: no lean, no flip, no 3D context. */
  active?: boolean;
  /** Controlled flip state (optional; uncontrolled if omitted) */
  flipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  /** Show a visible corner flip button (default: false: the card itself is the button, and a hidden one appears only on keyboard focus). */
  showFlipHint?: boolean;
};

/** A card that leans toward the mouse and, when it has a back, turns over on a click, a tap or the corner button. */
export function TiltCard({ front, back, className, active = true, flipped: controlled, onFlippedChange, showFlipHint = false }: TiltCardProps) {
  const [flippedState, setFlipped] = useState(false);
  const flipped = active && (controlled ?? flippedState);
  const toggle = () => {
    const next = !flipped;
    if (controlled === undefined) setFlipped(next);
    onFlippedChange?.(next);
  };
  const stage = useRef<HTMLDivElement>(null);

  // Written straight to the element: a pointer move must not re-render the card.
  const lean = (event: PointerEvent) => {
    const el = stage.current;
    // A finger is busy swiping the rail, so only a mouse or pen tilts.
    if (!active || !el || event.pointerType === "touch") return;
    const box = el.getBoundingClientRect();
    const { rx, ry, gx, gy } = tiltAt(event.clientX - box.left, event.clientY - box.top, box.width, box.height);
    el.style.setProperty("--tilt-x", `${rx}deg`);
    el.style.setProperty("--tilt-y", `${ry}deg`);
    el.style.setProperty("--glare-x", `${gx}%`);
    el.style.setProperty("--glare-y", `${gy}%`);
    el.dataset.tilting = "";
  };
  const rest = () => {
    const el = stage.current;
    if (!el) return;
    el.removeAttribute("style");
    delete el.dataset.tilting;
  };

  const side = (children: ReactNode, hidden: boolean, extra?: string) => <div className={cn(styles.side, extra)} aria-hidden={hidden || undefined}>
    {children}
    <span aria-hidden="true" data-brand="default" data-theme="dark" className={styles.glare} />
  </div>;

  return <div ref={stage} className={cn(styles.stage, className)} onPointerMove={lean} onPointerLeave={rest}
    onClick={active && back ? toggle : undefined} data-flippable={active && back ? "" : undefined} data-inactive={active ? undefined : ""}>
    <div className={styles.tilt}>
      <div className={styles.flip} data-flipped={flipped || undefined} style={{ "--flip": flipped ? "180deg" : "0deg" } as CSSProperties}>
        {side(front, flipped)}
        {back ? side(back, !flipped, styles.back) : null}
      </div>
    </div>
    {active && back ? <button type="button" aria-pressed={flipped} aria-label="Flip card" data-hint={showFlipHint ? "" : undefined}
      // The stage already flips on a click; the button must not flip it a second time through the bubble.
      onClick={event => { event.stopPropagation(); toggle(); }}
      className={cn("wds-focus-ring", showFlipHint ? cn(styles.hint, "border border-border-default bg-surface-card/90 text-text-primary dark:border-disabled-border") : "sr-only rounded-full border border-border-strong bg-surface-card px-3 py-1 text-caption text-text-primary focus-visible:not-sr-only focus-visible:absolute focus-visible:right-2 focus-visible:bottom-2")}>
      {showFlipHint ? <RotateCcwIcon className="size-4" aria-hidden="true" /> : "Flip card"}
    </button> : null}
  </div>;
}
