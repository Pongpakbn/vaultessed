import Image from "next/image";

/**
 * The app logo (our white cat curled round a V coin) beside the wordmark. The dark-theme file is the same
 * image for now, since the white cat reads on a dark page; the slot stays in case the two ever differ.
 * Both load eagerly: a lazy, hidden dark file would only start loading on the theme switch.
 */
export function BrandMark({ size }: { size: number }) {
  return (
    <span className="shrink-0" style={{ width: size, height: size }}>
      <Image src="/brand/logo.png" alt="" width={size} height={size} unoptimized loading="eager" className="size-full dark:hidden" />
      <Image src="/brand/logo-dark.png" alt="" width={size} height={size} unoptimized loading="eager" className="hidden size-full dark:block" />
    </span>
  );
}
