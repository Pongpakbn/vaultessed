"use client";

import { getCatAvatarSrc, isCatAvatarId } from "@pongpakbn/cat-avatars";

import { cn } from "@/lib/utils";

/** Thai names often start with a leading vowel (เ แ โ ใ ไ) that is written before its consonant; use the consonant. */
function initialOf(name: string): string {
  return Array.from(name.trim()).find(char => !/[\u0E40-\u0E44]/.test(char)) ?? "U";
}

/**
 * The cat the person chose on the Workspace account page, or the first letter of their name when none is chosen.
 * Decorative: the name is always shown next to it or in the control's label.
 */
export function ProfileAvatar({ avatar, name, className }: { avatar?: string; name: string; className?: string }) {
  const src = avatar && isCatAvatarId(avatar) ? getCatAvatarSrc(avatar) : undefined;
  return (
    <span
      aria-hidden="true"
      className={cn("flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-default bg-surface-card text-sm font-semibold text-text-secondary", className)}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a 36px static WebP from public/; next/image adds nothing
        <img src={src} alt="" width={36} height={36} className="size-full object-cover" />
      ) : (
        initialOf(name)
      )}
    </span>
  );
}
