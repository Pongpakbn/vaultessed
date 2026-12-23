import { DatabaseIcon, InfoIcon, LockIcon, SunIcon, UserIcon, type IconProps } from "@pongpakbn/icons";
import type { ComponentType } from "react";

export type SettingsSection = {
  href: string;
  label: string;
  description: string;
  icon: ComponentType<IconProps>;
};

/** Settings categories in menu order: the nav, the panel heading, and each page's title read from here. */
export const SETTINGS = {
  profile: {
    href: "/settings",
    label: "Profile and account",
    description: "Your account and the name shown on the dashboard",
    icon: UserIcon,
  },
  security: {
    href: "/settings/security",
    label: "Security",
    description: "Change your password or delete your account",
    icon: LockIcon,
  },
  finance: {
    href: "/settings/finance",
    label: "Finances",
    description:
      "What is needed to work out safe to spend. You enter it yourself; no bank account is connected",
    icon: DatabaseIcon,
  },
  appearance: {
    href: "/settings/appearance",
    label: "Appearance",
    description: "Light, dark or device theme",
    icon: SunIcon,
  },
  about: {
    href: "/settings/about",
    label: "About",
    description: "Where data is kept, exporting, and what to check when something looks wrong",
    icon: InfoIcon,
  },
} satisfies Record<string, SettingsSection>;

export const SETTINGS_SECTIONS: SettingsSection[] = Object.values(SETTINGS);
