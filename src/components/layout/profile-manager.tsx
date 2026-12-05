"use client";

import { ProfileDialog } from "@pongpakbn/auth";
import type { AuthUser } from "@pongpakbn/auth";
import { saveProfile } from "@pongpakbn/auth/browser";
import { catAvatars, getCatAvatarSrc } from "@pongpakbn/cat-avatars";

import { PROFILE_CHANGED_EVENT } from "@/components/providers/auth-provider";
import { getTokenCache } from "@/lib/supabase/client";

const HUB_URL = "https://wds-workspace.vercel.app";
const avatars = catAvatars.map((cat) => ({ id: cat.id, name: cat.name, src: getCatAvatarSrc(cat.id), description: `${cat.descriptionTh} · ${cat.id}` }));

async function save(changes: { displayName?: string; avatar?: string | null }): Promise<boolean> {
  const ok = await saveProfile(changes, { cache: getTokenCache(), hubUrl: HUB_URL });
  if (ok) window.dispatchEvent(new Event(PROFILE_CHANGED_EVENT));
  return ok;
}

/** Manage the profile: name and picture are saved in the Workspace account (so they change in every project); the password is changed on the Workspace. */
export function ProfileManager({ open, onOpenChange, user }: { open: boolean; onOpenChange: (open: boolean) => void; user: AuthUser }) {
  return <ProfileDialog open={open} onOpenChange={onOpenChange} user={user} avatars={avatars} lang="th" onSave={save} accountHref={`${HUB_URL}/account`} />;
}
