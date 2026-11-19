import { CardsIcon } from "@pongpakbn/icons";

/** Compact web identity that stays readable beside the wordmark. */
export function BrandMark({ size }: { size: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-container-sm bg-action-primary-default text-action-primary-foreground" style={{ width: size, height: size }}><CardsIcon size="inherit" style={{ width: Math.round(size * 0.6), height: Math.round(size * 0.6) }} /></span>
  );
}
