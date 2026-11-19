import { CalendarClockIcon, CardsIcon, GridIcon, ListIcon, SettingsIcon, SignalIcon, type IconProps } from "@pongpakbn/icons";
import { TrendingUpIcon } from "@/components/shared/app-icons";
import type { ComponentType } from "react";

/** App name shown in the sidebar and mobile header. */
export const APP_NAME = "vaultessed";

export type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<IconProps>;
  /** Shown in the mobile bottom bar (two each side of the add button). */
  mobileTab: boolean;
  secondary?: true;
};

/** Single source of truth for navigation — shared by Sidebar and MobileNavigation. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "วันนี้", icon: GridIcon, mobileTab: true },
  { href: "/expenses", label: "รายการ", icon: ListIcon, mobileTab: true },
  { href: "/plans", label: "แผนการเงิน", icon: CalendarClockIcon, mobileTab: true },
  { href: "/reports", label: "รายงาน", icon: SignalIcon, mobileTab: true },
];

/** "/" is active only on exact match; other routes match by prefix. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/expenses" && ["/expenses", "/incomes", "/accounts", "/statements"].some(route => pathname === route || pathname.startsWith(`${route}/`))) return true;
  if (href === "/plans" && ["/plans", "/bills", "/budgets", "/balance-review", "/settings/finance"].some(route => pathname === route || pathname.startsWith(`${route}/`))) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const RECORD_LINKS = [
  { href: "/expenses", label: "รายจ่าย", icon: ListIcon },
  { href: "/incomes", label: "รายรับ", icon: TrendingUpIcon },
  { href: "/accounts", label: "บัญชี / โอนเงิน", icon: CardsIcon },
  { href: "/statements", label: "นำเข้า SCB", icon: ListIcon },
];
export const PLAN_LINKS = [
  { href: "/plans", label: "ภาพรวมแผน", icon: CalendarClockIcon },
  { href: "/bills", label: "บิลและผ่อนชำระ", icon: CalendarClockIcon },
  { href: "/budgets", label: "งบประมาณ", icon: CardsIcon },
  { href: "/settings/finance", label: "ยอดเงิน / เงินสำรอง", icon: SettingsIcon },
];
