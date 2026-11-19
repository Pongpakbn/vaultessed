"use client";

import { CheckIcon, MoonIcon, PresentationIcon, SunIcon, type IconProps } from "@pongpakbn/icons";
import type { ComponentType } from "react";


import { useTheme } from "@/components/providers/theme-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import type { ThemePreference } from "@/lib/theme";

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: ComponentType<IconProps> }[] = [
  { value: "light", label: "สว่าง", icon: SunIcon },
  { value: "dark", label: "มืด", icon: MoonIcon },
  { value: "system", label: "ตามระบบ", icon: PresentationIcon },
];

export function ThemeSection() {
  const { preference, setPreference } = useTheme();

  return (
    <SettingsSection
      title="ธีม"
      description="ตามระบบจะสลับสว่างหรือมืดตามการตั้งค่าของอุปกรณ์โดยอัตโนมัติ"
    >
      <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <legend className="sr-only">ธีม</legend>
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const selected = preference === value;
          return (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-3 rounded-container-sm border border-control-border p-3 transition-colors not-has-checked:hover:bg-background-subtle has-checked:border-action-primary-default has-checked:bg-action-primary-subtle has-checked:ring-1 has-checked:ring-action-primary-default has-focus-visible:ring-3 has-focus-visible:ring-focus-ring/50"
            >
              <input
                type="radio"
                name="theme"
                value={value}
                checked={selected}
                onChange={() => setPreference(value)}
                className="sr-only"
              />
              <Icon className="size-5 shrink-0 text-text-secondary" />
              <span className="flex-1 text-sm font-medium">{label}</span>
              {selected ? <CheckIcon className="size-4 shrink-0 text-text-link" /> : null}
            </label>
          );
        })}
      </fieldset>
    </SettingsSection>
  );
}
