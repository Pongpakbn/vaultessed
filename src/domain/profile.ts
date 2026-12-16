import type { Profile } from "../types/finance";

/**
 * The profile a user would get from their own account data: the display name sent at signup, else the email handle,
 * else the generic Thai default. Seeds a missing row, and stands in on screen while the row cannot be read.
 */
export function fallbackProfile(user: { id: string; email?: string | null; displayName?: string | null }): Profile {
  const name = user.displayName;
  return { id: user.id, displayName: (typeof name === "string" && name.trim()) || user.email?.split("@")[0] || "ผู้ใช้", username: null };
}
