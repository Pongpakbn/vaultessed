import Image from "next/image";

/**
 * The app logo (our white cat curled round a V coin) beside the wordmark, on a subtle rounded-md tile
 * (surface-card in light, surface-raised with a muted border in dark) so the white cat blends cleanly
 * in light mode and integrates into the dark header/sidebar without a stark white square.
 */
export function BrandMark({ size }: { size: number }) {
  return (
    // wds-allow: the logo tile pads in proportion to its size so the artwork scales at every size
    <span className="flex shrink-0 items-center justify-center rounded-md border border-transparent bg-surface-card p-[8%] dark:border-disabled-border dark:bg-surface-raised" style={{ width: size, height: size }}>
      <Image src="/brand/logo.png" alt="" width={size} height={size} unoptimized loading="eager" className="size-full" />
    </span>
  );
}
