import type { Metadata } from "next";

import { NotificationSettingsContent } from "@/components/settings/notification-settings-content";

export const metadata: Metadata = {
  title: "การแจ้งเตือน",
};

export default function NotificationSettingsPage() {
  return <NotificationSettingsContent />;
}
