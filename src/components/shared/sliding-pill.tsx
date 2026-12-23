"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Box = { x: number; width: number };

// Separate route pages (/expenses and /incomes) remount their switch; the last box per group survives the remount
// so the pill starts where the previous page left it and slides to the new tab instead of flickering in.
const lastBoxByGroup = new Map<string, Box>();

// The design system's segments paint their own selected fill; here the selection is one pill that slides between
// them, so the active segment goes transparent and every segment sits above the pill.
const SEGMENTS =
  "[&_[data-state=on]]:bg-transparent! [&_[data-state=on]]:border-transparent! [&_[data-state=on]]:shadow-none! " +
  "[&_[data-slot=segmented-control-item]]:relative [&_[data-slot=segmented-control-item]]:z-[1] " +
  "[&_[data-slot=segmented-nav]>a]:relative [&_[data-slot=segmented-nav]>a]:z-[1] " +
  // Soft recessed track (the same background-subtle as the progress tracks). The pill has no border: its surface-card fill
  // and the stronger label mark the selection, like the sidebar's active item. In dark, surface-overlay and surface-sunken
  // are the same grey as the track, so a pill in either would vanish.
  "[&_[data-slot=segmented-control]]:bg-background-subtle [&_[data-slot=segmented-nav]]:bg-background-subtle";

/**
 * Wraps a design-system SegmentedControl / SegmentedNav and slides one selection pill under its active segment
 * (`[data-state="on"]` or `[aria-current="page"]`). Nothing is drawn until the first client measurement, so
 * server markup is unchanged; the first placement does not animate, later moves do.
 */
export function SlidingPill({ children, fullWidth, className, groupKey }: { children: ReactNode; fullWidth?: boolean; className?: string; groupKey?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [animate, setAnimate] = useState(false);
  // A page that mounts into an existing group starts at the previous page's pill, then slides.
  const [fromBox] = useState(() => (groupKey ? lastBoxByGroup.get(groupKey) ?? null : null));
  const [moved, setMoved] = useState(false);

  // After every render: the active segment may have changed, or its label/count (and so its width) did.
  useLayoutEffect(() => {
    const measure = () => {
      const root = frame.current;
      const active = root?.querySelector<HTMLElement>('[data-state="on"], [aria-current="page"]');
      if (!root || !active) return setBox(null);
      const base = root.getBoundingClientRect().left;
      const rect = active.getBoundingClientRect();
      const next = { x: Math.round((rect.left - base) * 100) / 100, width: Math.round(rect.width * 100) / 100 };
      if (groupKey) lastBoxByGroup.set(groupKey, next);
      setBox(prev => (prev && prev.x === next.x && prev.width === next.width ? prev : next));
    };
    measure();
    const root = frame.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const track = root.firstElementChild;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    if (track) {
      observer.observe(track);
      Array.from(track.children).forEach(child => observer.observe(child));
      // A scrollable track moves its segments without resizing anything.
      track.addEventListener("scroll", measure, { passive: true });
    }
    return () => {
      observer.disconnect();
      track?.removeEventListener("scroll", measure);
    };
  });

  // Turn the transition on only after the first placement has been painted. With a remembered box the first paint is
  // the old position, and the next frame moves to the active tab with the transition on.
  useLayoutEffect(() => {
    if (box && !animate) {
      const id = requestAnimationFrame(() => {
        setAnimate(true);
        setMoved(true);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [box, animate]);
  const shown = box && fromBox && !moved ? fromBox : box;

  return (
    <div ref={frame} className={cn("relative max-w-full", fullWidth ? "w-full" : "inline-flex", SEGMENTS, className)}>
      {children}
      {shown ? (
        <span
          aria-hidden="true"
          data-sliding-pill=""
          className={cn(
            "pointer-events-none absolute top-1 bottom-1 left-0 rounded-control-sm bg-surface-card shadow-raised",
            animate && "transition-all duration-moderate ease-standard motion-reduce:transition-none",
          )}
          style={{ transform: `translateX(${shown!.x}px)`, width: shown!.width }}
        />
      ) : null}
    </div>
  );
}
