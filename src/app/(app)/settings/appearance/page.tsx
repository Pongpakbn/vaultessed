import type { Metadata } from "next";

import { SETTINGS } from "@/components/settings/settings-sections";
import { ThemeSection } from "@/components/settings/theme-section";

export const metadata: Metadata = {
  title: SETTINGS.appearance.label,
};

export default function AppearanceSettingsPage() {
  return <ThemeSection />;
}
