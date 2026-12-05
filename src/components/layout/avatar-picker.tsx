"use client";

import { AvatarPickerDialog } from "@pongpakbn/auth";
import { saveAvatar } from "@pongpakbn/auth/browser";
import { catAvatars, getCatAvatarSrc } from "@pongpakbn/cat-avatars";

import { PROFILE_CHANGED_EVENT } from "@/components/providers/auth-provider";
import { getTokenCache } from "@/lib/supabase/client";

const HUB_URL = "https://wds-workspace.vercel.app";
const avatars = catAvatars.map((cat) => ({ id: cat.id, name: cat.name, src: getCatAvatarSrc(cat.id) }));

async function save(avatar: string | null): Promise<boolean> {
  const ok = await saveAvatar(avatar, { cache: getTokenCache(), hubUrl: HUB_URL });
  if (ok) window.dispatchEvent(new Event(PROFILE_CHANGED_EVENT));
  return ok;
}

/** Choose the profile picture. It is saved in the Workspace account, so it changes in every project. */
export function AvatarPicker({ open, onOpenChange, current }: { open: boolean; onOpenChange: (open: boolean) => void; current?: string }) {
  return <AvatarPickerDialog open={open} onOpenChange={onOpenChange} avatars={avatars} current={current} lang="th" onSave={save} />;
}
