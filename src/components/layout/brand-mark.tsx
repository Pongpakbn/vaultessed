import Image from "next/image";

/**
 * The app logo (hand-drawn cards with a V) beside the wordmark. The dark theme gets its own file,
 * because the solid-ink back card would vanish against a dark page. Both load eagerly: a lazy, hidden
 * dark file would only start loading on the theme switch and leave the mark blank for a moment.
 */
export function BrandMark({ size }: { size: number }) {
  return (
    <span className="shrink-0" style={{ width: size, height: size }}>
      <Image src="/brand/logo.png" alt="" width={size} height={size} unoptimized loading="eager" className="size-full dark:hidden" />
      <Image src="/brand/logo-dark.png" alt="" width={size} height={size} unoptimized loading="eager" className="hidden size-full dark:block" />
    </span>
  );
}
