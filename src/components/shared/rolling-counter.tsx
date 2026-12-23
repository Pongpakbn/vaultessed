"use client";

import { useEffect, useState, type CSSProperties } from "react";

import { cn } from "@/lib/utils";
import styles from "./rolling-counter.module.css";

export type RollingCounterProps = {
  /** Numeric value in THB */
  value: number;
  /** Show explicit + / − sign (default: false) */
  signed?: boolean;
  /** Decimal digits (default: 2) */
  decimals?: 0 | 2;
  /** Override currency prefix (default: "฿") */
  currency?: string;
  /** Roll up from zero when first shown (default: true). False shows the value at once, and only rolls on later changes. */
  intro?: boolean;
  className?: string;
};

export type RollingChar = { char: string; digit: number | null };

/** The full text a screen reader gets, e.g. "−฿1,250.00". An amount that rounds to zero is never shown as negative. */
export function formatRolling(value: number, { signed = false, decimals = 2, currency = "฿" }: Pick<RollingCounterProps, "signed" | "decimals" | "currency"> = {}): string {
  const digits = new Intl.NumberFormat("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Math.abs(value));
  const zero = Number(digits.replace(/,/g, "")) === 0;
  const sign = value < 0 && !zero ? "−" : signed && value > 0 && !zero ? "+" : "";
  return `${sign}${currency}${digits}`;
}

/** The formatted text split per character: digits carry their 0-9 value (they roll), everything else stands still. */
export function rollingChars(formatted: string): RollingChar[] {
  return Array.from(formatted, char => ({ char, digit: /^[0-9]$/.test(char) ? Number(char) : null }));
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Baht amount whose digits roll like an odometer when the value changes. Colour is inherited from the parent. */
export function RollingCounter({ value, signed = false, decimals = 2, currency = "฿", intro = true, className }: RollingCounterProps) {
  // Columns first sit on 0 and move to their digit one frame after mount, so the first showing rolls too, not only later changes.
  const [settled, setSettled] = useState(!intro);
  useEffect(() => {
    if (settled) return;
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setSettled(true)));
    return () => cancelAnimationFrame(frame);
  }, [settled]);
  const formatted = formatRolling(value, { signed, decimals, currency });
  const chars = rollingChars(formatted);
  let digitCol = 0;
  return <span className={cn(styles.counter, "tabular-nums", className)}>
    <span className="sr-only">{formatted}</span>
    <span aria-hidden="true" className={styles.visual}>
      {/* Keyed from the right, so a column keeps its place (and rolls) when the amount gains or loses a digit on the left. */}
      {chars.map(({ char, digit }, index) => {
        if (digit === null) {
          return <span key={`s${chars.length - index}`} className={styles.fixed}>{char}</span>;
        }
        const col = digitCol++;
        return <span key={`d${chars.length - index}`} className={styles.cell}>
          <span className={styles.column} style={{ "--digit": settled ? digit : 0, "--col": col } as CSSProperties}>
            {DIGITS.map(n => <span key={n}>{n}</span>)}
          </span>
        </span>;
      })}
    </span>
  </span>;
}
