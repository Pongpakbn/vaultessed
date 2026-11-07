import { Wallet } from "lucide-react";

/** Compact web identity that stays readable beside the wordmark. */
export function BrandMark({ size }: { size: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground" style={{ width: size, height: size }}><Wallet size={Math.round(size * 0.6)} aria-hidden="true" /></span>
  );
}
