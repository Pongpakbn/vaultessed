"use client";

import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";

import { useTheme } from "@/components/providers/theme-provider";
import { SettingsSection } from "@/components/settings/settings-section";
import type { ThemePreference } from "@/lib/theme";

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "สว่าง", icon: Sun },
  { value: "dark", label: "มืด", icon: Moon },
  { value: "system", label: "ตามระบบ", icon: Monitor },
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
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-input p-3 transition-colors not-has-checked:hover:bg-muted has-checked:border-primary has-checked:bg-primary-soft has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="theme"
                value={value}
                checked={selected}
                onChange={() => setPreference(value)}
                className="sr-only"
              />
              <Icon className="size-5 shrink-0 text-muted-foreground" />
              <span className="flex-1 text-sm font-medium">{label}</span>
              {selected ? <Check className="size-4 shrink-0 text-primary" /> : null}
            </label>
          );
        })}
      </fieldset>
    </SettingsSection>
  );
}
