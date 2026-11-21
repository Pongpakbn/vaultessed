"use client";

import { MoonIcon, PresentationIcon, SunIcon, type IconProps } from "@pongpakbn/icons";
import { SegmentedControl } from "@pongpakbn/ui";
import type { ComponentType } from "react";

import { useTheme } from "@/components/providers/theme-provider";
import type { ThemePreference } from "@/lib/theme";

const OPTIONS: { value: ThemePreference; label: string; icon: ComponentType<IconProps> }[] = [
  { value: "light", label: "สว่าง", icon: SunIcon },
  { value: "dark", label: "มืด", icon: MoonIcon },
  { value: "system", label: "ตามระบบ", icon: PresentationIcon },
];

/**
 * Light / dark / follow-the-system switch for the sidebar and the More page, so the theme is one
 * tap away. Settings > การแสดงผล stays as the full explanation. Icon-only; each option keeps its
 * name for screen readers.
 */
export function ThemeToggle({ className, size = "sm" }: { className?: string; size?: "sm" | "md" }) {
  const { preference, setPreference } = useTheme();
  return (
    <SegmentedControl<ThemePreference>
      aria-label="ธีม"
      size={size}
      fullWidth
      className={className}
      value={preference}
      onValueChange={setPreference}
      options={OPTIONS.map(({ value, label, icon: Icon }) => ({
        value,
        label: <span className="sr-only">{label}</span>,
        icon: <Icon className="size-4" aria-hidden="true" />,
      }))}
    />
  );
}
