import type { Metadata } from "next";

import { ProfileSettingsContent } from "@/components/settings/profile-settings-content";
import { SETTINGS } from "@/components/settings/settings-sections";

export const metadata: Metadata = {
  title: SETTINGS.profile.label,
};

export default function SettingsPage() {
  return <ProfileSettingsContent />;
}
