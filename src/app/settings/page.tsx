import type { Metadata } from "next";

import { SettingsContent } from "@/components/settings/settings-content";

export const metadata: Metadata = {
  title: "ตั้งค่า",
};

export default function SettingsPage() {
  return <SettingsContent />;
}
