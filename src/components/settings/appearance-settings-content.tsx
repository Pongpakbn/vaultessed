"use client";

import Link from "next/link";

import { useTheme } from "@/components/providers/theme-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { buttonVariants } from "@/components/ui/button";
import type { ThemePreference } from "@/lib/theme";

/** App theme: light, dark, or follow the device. The choice is a cookie, so it applies before the first paint. */
export function AppearanceSettingsContent() {
  const { preference, setPreference } = useTheme();
  return <>
    <SettingsSection title="ธีมของแอป" description="สว่าง มืด หรือตามการตั้งค่าของอุปกรณ์ จำไว้บนเบราว์เซอร์นี้">
      <SegmentedControl<ThemePreference> label="ธีมของแอป" value={preference} onChange={setPreference} options={[
        ["light", "สว่าง"], ["dark", "มืด"], ["system", "ตามอุปกรณ์"],
      ]} />
    </SettingsSection>
    <SettingsSection title="สีและลวดลายของบัตร" description="ตัวละคร สีบัตร และลวดลายปรับได้ทีละใบจากหน้าบัญชีและบัตร">
      <Link href="/wallet" className={buttonVariants({ variant: "outline" })}>ไปที่บัญชีและบัตร</Link>
    </SettingsSection>
  </>;
}
