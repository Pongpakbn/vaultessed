import Image from "next/image";

/** The sugar-glider mascot that stands in for a logo. */
export function BrandMark({ size }: { size: number }) {
  return (
    <Image
      src="/brand/mascot.webp"
      alt=""
      width={size}
      height={size}
      unoptimized
      className="shrink-0"
    />
  );
}
