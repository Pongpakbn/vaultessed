import type { Metadata } from "next";

import { SecuritySettingsContent } from "@/components/settings/security-settings-content";
import { SETTINGS } from "@/components/settings/settings-sections";

export const metadata: Metadata = {
  title: SETTINGS.security.label,
};

export default function SecuritySettingsPage() {
  return <SecuritySettingsContent />;
}
