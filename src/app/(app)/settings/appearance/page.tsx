import type { Metadata } from "next";
import { AppearanceSettingsContent } from "@/components/settings/appearance-settings-content";
import { SETTINGS } from "@/components/settings/settings-sections";

export const metadata: Metadata = { title: SETTINGS.appearance.label };

export default function AppearanceSettingsPage() {
  return <AppearanceSettingsContent />;
}
