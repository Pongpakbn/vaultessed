import {
  Banknote,
  Bell,
  Info,
  Palette,
  Plug,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export type SettingsSection = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

/** Settings categories in menu order: the nav, the panel heading, and each page's title read from here. */
export const SETTINGS = {
  profile: {
    href: "/settings",
    label: "โปรไฟล์และบัญชี",
    description: "บัญชีที่ใช้อยู่และชื่อที่แสดงบนแดชบอร์ด",
    icon: UserRound,
  },
  security: {
    href: "/settings/security",
    label: "ความปลอดภัย",
    description: "เปลี่ยนรหัสผ่านและลบบัญชี",
    icon: ShieldCheck,
  },
  finance: {
    href: "/settings/finance",
    label: "ข้อมูลการเงิน",
    description:
      "ข้อมูลสำหรับคำนวณยอดที่ใช้ได้อย่างปลอดภัย (Safe to Spend) — กรอกเอง ไม่มีการเชื่อมต่อบัญชีธนาคาร",
    icon: Banknote,
  },
  notifications: {
    href: "/settings/notifications",
    label: "การแจ้งเตือน",
    description: "เลือกการแจ้งเตือนที่ต้องการรับทาง LINE — บันทึกทันทีที่เปลี่ยน",
    icon: Bell,
  },
  integrations: {
    href: "/settings/integrations",
    label: "การเชื่อมต่อ",
    description: "เชื่อมบัญชีภายนอกกับแดชบอร์ดของคุณ",
    icon: Plug,
  },
  appearance: {
    href: "/settings/appearance",
    label: "การแสดงผล",
    description: "ธีมสีของแดชบอร์ด",
    icon: Palette,
  },
  about: {
    href: "/settings/about",
    label: "เกี่ยวกับระบบ",
    description: "ที่เก็บข้อมูลและฟีเจอร์ที่กำลังจะมา",
    icon: Info,
  },
} satisfies Record<string, SettingsSection>;

export const SETTINGS_SECTIONS: SettingsSection[] = Object.values(SETTINGS);
