import {
  CalendarClock,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Settings,
  TrendingUp,
  Wallet,
  ChartNoAxesColumn,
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
  secondary?: true;
};

/** Single source of truth for navigation — shared by Sidebar and MobileNavigation. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "วันนี้", icon: LayoutDashboard, mobileTab: true },
  { href: "/expenses", label: "รายการ", icon: Receipt, mobileTab: true },
  { href: "/plans", label: "แผนการเงิน", icon: CalendarClock, mobileTab: true },
  { href: "/reports", label: "รายงาน", icon: ChartNoAxesColumn, mobileTab: true },
];

/** "/" is active only on exact match; other routes match by prefix. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/expenses" && ["/expenses", "/incomes", "/accounts", "/statements"].some(route => pathname === route || pathname.startsWith(`${route}/`))) return true;
  if (href === "/plans" && ["/plans", "/bills", "/budgets", "/balance-review", "/settings/finance"].some(route => pathname === route || pathname.startsWith(`${route}/`))) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const RECORD_LINKS = [
  { href: "/expenses", label: "รายจ่าย", icon: Receipt },
  { href: "/incomes", label: "รายรับ", icon: TrendingUp },
  { href: "/accounts", label: "บัญชี / โอนเงิน", icon: Wallet },
  { href: "/statements", label: "นำเข้า SCB", icon: Receipt },
];
export const PLAN_LINKS = [
  { href: "/plans", label: "ภาพรวมแผน", icon: CalendarClock },
  { href: "/bills", label: "บิลและผ่อนชำระ", icon: CalendarClock },
  { href: "/budgets", label: "งบประมาณ", icon: PiggyBank },
  { href: "/settings/finance", label: "ยอดเงิน / เงินสำรอง", icon: Settings },
];
