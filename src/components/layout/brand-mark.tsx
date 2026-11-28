import Image from "next/image";

/**
 * The app logo (hand-drawn cards with a V) beside the wordmark. The dark theme gets its own file,
 * because the solid-ink back card would vanish against a dark page.
 */
export function BrandMark({ size }: { size: number }) {
  return (
    <span className="shrink-0" style={{ width: size, height: size }}>
      <Image src="/brand/logo.png" alt="" width={size} height={size} unoptimized className="size-full dark:hidden" />
      <Image src="/brand/logo-dark.png" alt="" width={size} height={size} unoptimized className="hidden size-full dark:block" />
    </span>
  );
}
