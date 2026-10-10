import type { Metadata } from "next";

import { FinanceSettingsContent } from "@/components/settings/finance-settings-content";
import { SETTINGS } from "@/components/settings/settings-sections";

export const metadata: Metadata = {
  title: SETTINGS.finance.label,
};

export default function FinanceSettingsPage() {
  return <FinanceSettingsContent />;
}
