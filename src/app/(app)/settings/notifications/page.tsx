import type { Metadata } from "next";

import { NotificationSettingsContent } from "@/components/settings/notification-settings-content";
import { SETTINGS } from "@/components/settings/settings-sections";

export const metadata: Metadata = {
  title: SETTINGS.notifications.label,
};

export default function NotificationSettingsPage() {
  return <NotificationSettingsContent />;
}
