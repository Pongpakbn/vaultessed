import type { Metadata } from "next";

import { AboutSettingsContent } from "@/components/settings/about-settings-content";
import { SETTINGS } from "@/components/settings/settings-sections";

export const metadata: Metadata = {
  title: SETTINGS.about.label,
};

export default function AboutSettingsPage() {
  return <AboutSettingsContent />;
}
