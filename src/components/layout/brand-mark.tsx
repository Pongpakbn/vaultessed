import Image from "next/image";

/**
 * The app logo (our white cat curled round a V coin) beside the wordmark, always on a white rounded-md tile
 * (surface-card in light, surface-inverse in dark: both near-white in mono, and no raw palette colour).
 * The tile makes the mark look the same in light and dark, so there is one image and nothing to swap when
 * the theme changes (no flicker). On a light page the tile blends in; on a dark page it reads as a white
 * rounded square holding the cat.
 */
export function BrandMark({ size }: { size: number }) {
  return (
    // wds-allow: the logo tile pads in proportion to its size so the artwork scales at every size
    <span className="flex shrink-0 items-center justify-center rounded-md bg-surface-card p-[8%] dark:bg-surface-inverse" style={{ width: size, height: size }}>
      <Image src="/brand/logo.png" alt="" width={size} height={size} unoptimized loading="eager" className="size-full" />
    </span>
  );
}
