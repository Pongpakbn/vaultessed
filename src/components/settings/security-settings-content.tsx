"use client";

import { useAuth } from "@/components/providers/auth-provider";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";

export function SecuritySettingsContent() {
  const { user } = useAuth();

  return user?.email ? <DeleteAccountSection email={user.email} /> : null;
}
