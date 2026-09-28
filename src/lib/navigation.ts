import {
  CalendarClock,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Settings,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

/** App name shown in the sidebar and mobile header. */
export const APP_NAME = "แดชบอร์ดการเงิน";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

/** Single source of truth for navigation — shared by Sidebar and MobileNavigation. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "แดชบอร์ด", icon: LayoutDashboard },
  { href: "/expenses", label: "รายจ่าย", icon: Receipt },
  { href: "/incomes", label: "รายรับ", icon: TrendingUp },
  { href: "/bills", label: "บิลประจำ", icon: CalendarClock },
  { href: "/budgets", label: "งบประมาณ", icon: PiggyBank },
  { href: "/settings", label: "ตั้งค่า", icon: Settings },
];

/** "/" is active only on exact match; other routes match by prefix. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
