"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Slider } from "@pongpakbn/ui";
import { hexToHsv, hsvToHex, hsvToRgb, wheelPoint, type Hsv } from "@/lib/color";
import { cn } from "@/lib/utils";
import styles from "./color-wheel.module.css";

/** Drawn size of the wheel in CSS pixels; the canvas is drawn at up to 2x for sharp screens. */
const SIZE = 176;

/**
 * A round color wheel: tap or drag to pick hue (around) and saturation (outwards), with brightness on a slider.
 * The design system has no color picker yet, so this lives here. Keyboard: arrows move around and in or out.
 */
export function ColorWheel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  // Black or grey lose their hue in #rrggbb, so the last picked hue and saturation are held while they still match.
  const [held, setHeld] = useState<Hsv | null>(null);
  const hsv = held && hsvToHex(held) === value ? held : hexToHsv(value);
  const set = (next: Hsv) => { setHeld(next); onChange(hsvToHex(next)); };

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const px = Math.round(SIZE * Math.min(window.devicePixelRatio || 1, 2));
    element.width = px;
    element.height = px;
    const image = context.createImageData(px, px);
    const radius = px / 2;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const dx = x + 0.5 - radius, dy = y + 0.5 - radius, distance = Math.hypot(dx, dy);
        if (distance > radius) continue;
        const [r, g, b] = hsvToRgb({ ...wheelPoint(dx, dy, radius), v: hsv.v });
        const i = (y * px + x) * 4;
        image.data[i] = r;
        image.data[i + 1] = g;
        image.data[i + 2] = b;
        image.data[i + 3] = Math.round(255 * Math.min(1, radius - distance)); // a soft 1px rim instead of jagged pixels
      }
    }
    context.putImageData(image, 0, 0);
  }, [hsv.v]);

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    set({ ...wheelPoint(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2, box.width / 2), v: hsv.v });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    const step = event.shiftKey ? 15 : 5;
    const moves: Record<string, Partial<Hsv>> = {
      ArrowRight: { h: (hsv.h + step) % 360 },
      ArrowLeft: { h: (hsv.h - step + 360) % 360 },
      ArrowUp: { s: Math.min(1, hsv.s + step / 100) },
      ArrowDown: { s: Math.max(0, hsv.s - step / 100) },
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    set({ ...hsv, ...moves[event.key] });
  };

  const angle = (hsv.h * Math.PI) / 180;
  const hue = Math.round(hsv.h) % 360; // 359.6 reads as 0, not 360
  return <div className="flex flex-wrap items-center gap-5">
    <div className={styles.wheel}
      // preventDefault stops the mousedown that would move focus to the page instead of the thumb.
      onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); pick(event); thumb.current?.focus(); }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event); }}>
      <canvas ref={canvas} aria-hidden="true" className={styles.canvas} />
      <span ref={thumb} role="slider" tabIndex={0} aria-label="Color wheel" aria-valuemin={0} aria-valuemax={359} aria-valuenow={hue}
        aria-valuetext={`Hue ${hue} degrees, saturation ${Math.round(hsv.s * 100)}%`} onKeyDown={onKeyDown}
        className={cn(styles.thumb, "wds-focus-ring")}
        style={{ left: `${50 + Math.cos(angle) * hsv.s * 50}%`, top: `${50 + Math.sin(angle) * hsv.s * 50}%`, backgroundColor: value }} />
    </div>
    <div className="min-w-40 flex-1 space-y-4">
      <Slider label="Brightness" min={0} max={100} step={1} value={[Math.round(hsv.v * 100)]} showValue formatValue={n => `${n}%`}
        onValueChange={([n]) => set({ ...hsv, v: n / 100 })} />
      <p className="flex items-center gap-2 text-label-sm">
        <span aria-hidden="true" className={styles.swatch} style={{ backgroundColor: value }} />
        <span className="font-mono text-text-secondary">{value.toUpperCase()}</span>
      </p>
    </div>
  </div>;
}
