"use client";

import { ArrowRightIcon } from "@pongpakbn/icons";
import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent } from "react";

import { cn } from "@/lib/utils";
import styles from "./slide-commit.module.css";

export type SlideCommitProps = {
  label: string;
  busyLabel?: string;
  disabled?: boolean;
  busy?: boolean;
  tone?: "primary" | "danger";
  onCommit: () => void | Promise<void>;
  className?: string;
};

/** The share of the track the thumb must pass before releasing it commits. */
export const SLIDE_COMMIT_THRESHOLD = 0.85;

/** How far along the track a drag is, 0..1. A track with no room to travel never progresses. */
export function slideProgress(deltaX: number, maxTravel: number): number {
  if (!Number.isFinite(deltaX) || !(maxTravel > 0)) return 0;
  return Math.min(1, Math.max(0, deltaX / maxTravel));
}

export function shouldCommit(progress: number): boolean {
  return progress >= SLIDE_COMMIT_THRESHOLD;
}

type Drag = { pointerId: number; startX: number; travel: number; progress: number };

/** Slide-to-confirm control. Drag the thumb past 85% or focus it and press Enter / Space. */
export function SlideCommit({ label, busyLabel, disabled = false, busy = false, tone = "primary", onCommit, className }: SlideCommitProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const committing = useRef(false);
  const inactive = disabled || busy;

  const setProgress = useCallback((value: number) => {
    rootRef.current?.style.setProperty("--slide-progress", String(value));
  }, []);

  const setDragging = useCallback((on: boolean) => {
    if (rootRef.current) rootRef.current.dataset.dragging = on ? "true" : "false";
  }, []);

  const commit = useCallback(async () => {
    if (committing.current) return;
    committing.current = true;
    try {
      await onCommit();
    } finally {
      committing.current = false;
      setDragging(false);
      setProgress(0);
    }
  }, [onCommit, setDragging, setProgress]);

  // Never leave the thumb parked at the end once the parent is no longer busy or the control is disabled.
  useEffect(() => {
    if (!busy && !committing.current) setProgress(0);
  }, [busy, setProgress]);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    const root = rootRef.current;
    if (inactive || !root || e.button !== 0) return;
    const thumb = e.currentTarget;
    const travel = root.clientWidth - thumb.offsetWidth - thumb.offsetLeft * 2;
    thumb.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, startX: e.clientX, travel, progress: 0 };
    root.style.setProperty("--slide-travel", `${Math.max(0, travel)}px`);
    setDragging(true);
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    d.progress = slideProgress(e.clientX - d.startX, d.travel);
    setProgress(d.progress);
  };

  const release = (e: PointerEvent<HTMLButtonElement>, canCommit: boolean) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (canCommit && shouldCommit(d.progress)) {
      // Hold the thumb at the end while the commit runs; commit() springs it back afterwards.
      setProgress(1);
      setDragging(false);
      void commit();
    } else {
      setDragging(false);
      setProgress(0);
    }
  };

  const text = busy ? (busyLabel ?? label) : label;
  const style = { "--slide-progress": 0 } as CSSProperties;

  return (
    <div
      ref={rootRef}
      style={style}
      data-dragging="false"
      aria-busy={busy || undefined}
      className={cn(
        styles.root,
        "border border-border-default bg-background-subtle dark:border-disabled-border",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(styles.fill, tone === "danger" ? "bg-action-danger-default" : "bg-action-primary-default")}
      />
      <span aria-hidden="true" className={cn(styles.label, "text-label-md text-text-secondary")}>{text}</span>
      <button
        type="button"
        disabled={inactive}
        aria-label={text}
        // detail === 0 is a keyboard (Enter / Space) or assistive-tech activation; mouse and touch commit by dragging.
        onClick={e => { if (e.detail === 0) void commit(); }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={e => release(e, true)}
        onPointerCancel={e => release(e, false)}
        className={cn(
          styles.thumb,
          "wds-focus-ring border border-border-default bg-surface-card text-text-primary shadow-raised disabled:text-disabled-foreground",
        )}
      >
        <ArrowRightIcon className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
