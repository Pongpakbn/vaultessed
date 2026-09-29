import type { Metadata } from "next";

import { FinanceSettingsContent } from "@/components/settings/finance-settings-content";

export const metadata: Metadata = {
  title: "ตั้งค่าการเงิน",
};

export default function FinanceSettingsPage() {
  return <FinanceSettingsContent />;
}
