import {
  CalendarClock,
  Inbox,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Settings,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/** App name shown in the sidebar and mobile header. */
export const APP_NAME = "vaultessed";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the mobile bottom bar (two each side of the add button). */
  mobileTab: boolean;
  /** Carries the pending-review count beside its label. */
  showsPendingCount?: true;
};

export const PENDING_HREF = "/pending";

/** Single source of truth for navigation — shared by Sidebar and MobileNavigation. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "แดชบอร์ด", icon: LayoutDashboard, mobileTab: true },
  { href: "/expenses", label: "รายจ่าย", icon: Receipt, mobileTab: true },
  {
    href: PENDING_HREF,
    label: "รอตรวจสอบ",
    icon: Inbox,
    mobileTab: false,
    showsPendingCount: true,
  },
  { href: "/incomes", label: "รายรับ", icon: TrendingUp, mobileTab: true },
  { href: "/bills", label: "บิลประจำ", icon: CalendarClock, mobileTab: true },
  { href: "/budgets", label: "งบประมาณ", icon: PiggyBank, mobileTab: false },
  { href: "/accounts", label: "บัญชีและเงินโอน", icon: Wallet, mobileTab: false },
  { href: "/settings", label: "ตั้งค่า", icon: Settings, mobileTab: false },
];

/** "/" is active only on exact match; other routes match by prefix. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
