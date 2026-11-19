import { CardsIcon, CheckCircleIcon, InfoIcon, SlidersHorizontalIcon, UserIcon, type IconProps } from "@pongpakbn/icons";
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
    label: "โปรไฟล์และบัญชี",
    description: "บัญชีที่ใช้อยู่และชื่อที่แสดงบนแดชบอร์ด",
    icon: UserIcon,
  },
  security: {
    href: "/settings/security",
    label: "ความปลอดภัย",
    description: "เปลี่ยนรหัสผ่านและลบบัญชี",
    icon: CheckCircleIcon,
  },
  finance: {
    href: "/settings/finance",
    label: "ข้อมูลการเงิน",
    description:
      "ข้อมูลสำหรับคำนวณยอดที่ใช้ได้อย่างปลอดภัย (Safe to Spend) — กรอกเอง ไม่มีการเชื่อมต่อบัญชีธนาคาร",
    icon: CardsIcon,
  },
  appearance: {
    href: "/settings/appearance",
    label: "การแสดงผล",
    description: "ธีมสีของแดชบอร์ด",
    icon: SlidersHorizontalIcon,
  },
  about: {
    href: "/settings/about",
    label: "เกี่ยวกับระบบ",
    description: "ที่เก็บข้อมูล การส่งออก และวิธีตรวจสอบเมื่อข้อมูลไม่ตรง",
    icon: InfoIcon,
  },
} satisfies Record<string, SettingsSection>;

export const SETTINGS_SECTIONS: SettingsSection[] = Object.values(SETTINGS);
