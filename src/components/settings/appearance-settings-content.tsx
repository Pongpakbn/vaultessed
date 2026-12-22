"use client";

import Link from "next/link";
import { MoonIcon, SunIcon } from "@pongpakbn/icons";

import { useTheme } from "@/components/providers/theme-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { buttonVariants } from "@/components/ui/button";
import type { ThemePreference } from "@/lib/theme";

/** Monitor glyph for "follow the device". @pongpakbn/icons has no monitor icon, so this mirrors its Icon attributes (24 grid, 1.75 stroke, currentColor, md size). */
function MonitorIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
      style={{ width: "var(--wds-size-icon-md, 1.25rem)", height: "var(--wds-size-icon-md, 1.25rem)", flexShrink: 0 }}
    >
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M12 16v4M8 20h8" />
    </svg>
  );
}

/** App theme: light, dark, or follow the device. The choice is a cookie, so it applies before the first paint. */
export function AppearanceSettingsContent() {
  const { preference, setPreference } = useTheme();
  return <>
    <SettingsSection title="App theme" description="Light, dark or the same as your device. Remembered in this browser">
      <SegmentedControl<ThemePreference> label="App theme" value={preference} onChange={setPreference} options={[
        ["light", "Light", { icon: <SunIcon aria-hidden />, title: "Light" }],
        ["dark", "Dark", { icon: <MoonIcon aria-hidden />, title: "Dark" }],
        ["system", "Device", { icon: <MonitorIcon />, title: "Device" }],
      ]} />
    </SettingsSection>
    <SettingsSection title="Card images, colors and patterns" description="Set each card’s image, color and pattern on the accounts & cards page">
      <Link href="/wallet" className={buttonVariants({ variant: "outline" })}>Go to accounts & cards</Link>
    </SettingsSection>
  </>;
}
