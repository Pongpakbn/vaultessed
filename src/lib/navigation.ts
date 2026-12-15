import { CalendarClockIcon, CardsIcon, FlagIcon, HomeIcon, ListIcon, MoreHorizontalIcon, SettingsIcon, SignalIcon, TagsIcon, UploadIcon, type IconProps } from "@pongpakbn/icons";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import type { ComponentType } from "react";

/** App name shown in the sidebar and mobile header. */
export const APP_NAME = "vaultessed";

export type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<IconProps>;
  /** One-line hint shown on the mobile "More" page. */
  description?: string;
};

/**
 * Desktop sidebar: five pillars, the same on desktop and mobile. This is the first, ungrouped block
 * (ภาพรวม · รายการ · บัญชีและบัตร); the planning block (no label, like the others), รายงาน and ตั้งค่า follow.
 */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "ภาพรวม", icon: HomeIcon },
  { href: "/expenses", label: "รายการ", icon: ListIcon },
  { href: "/wallet", label: "บัญชีและบัตร", icon: CardsIcon },
];

/** Desktop sidebar, the planning block: bills, budgets and goals. */
export const PLAN_NAV_ITEMS: NavItem[] = [
  { href: "/bills", label: "บิล", icon: CalendarClockIcon },
  { href: "/budgets", label: "งบประมาณ", icon: TagsIcon, description: "ตั้งงบรายหมวด ดูว่าเหลือเท่าไร" },
  { href: "/goals", label: "เป้าหมายออม", icon: FlagIcon, description: "ยอดที่อยากเก็บ และเดือนละเท่าไร" },
];

/** Desktop sidebar, after the plan group. */
export const REPORTS_NAV_ITEM: NavItem = { href: "/reports", label: "รายงาน", icon: SignalIcon, description: "สรุปรายเดือนและแนวโน้ม" };

export const SETTINGS_NAV_ITEM: NavItem = { href: "/settings", label: "ตั้งค่า", icon: SettingsIcon, description: "โปรไฟล์ ความปลอดภัย ยอดเงินจริง และรอบเงินเดือน" };

/** Mobile "More" page: everything that is not a bottom tab. */
export const MORE_ITEMS: NavItem[] = [
  { href: "/wallet", label: "บัญชีและบัตร", icon: CardsIcon, description: "ดูบัญชีเป็นบัตร จัดการบัญชีและเงินโอน" },
  ...PLAN_NAV_ITEMS.filter(item => item.href !== "/bills"),
  REPORTS_NAV_ITEM,
];

/** Mobile bottom bar: two tabs each side of the add button. */
export const MOBILE_TABS: NavItem[] = [
  { href: "/", label: "ภาพรวม", icon: HomeIcon },
  { href: "/expenses", label: "รายการ", icon: ListIcon },
  { href: "/bills", label: "บิล", icon: CalendarClockIcon },
  { href: "/more", label: "เพิ่มเติม", icon: MoreHorizontalIcon },
];

const RECORD_ROUTES = ["/expenses", "/incomes", "/statements"];
// /balance-review checks rows against the balance set in ตั้งค่า > ข้อมูลการเงิน, so it belongs to settings.
const WALLET_ROUTES = ["/wallet", "/accounts"];
const SETTINGS_ROUTES = ["/settings", "/balance-review"];
const MORE_ROUTES = ["/more", "/wallet", "/budgets", "/reports", "/goals", "/balance-review", "/accounts", "/settings"];

const under = (pathname: string, route: string) => pathname === route || pathname.startsWith(`${route}/`);

/** "/" is active only on exact match; other routes match by prefix. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/expenses") return RECORD_ROUTES.some(route => under(pathname, route));
  // The wallet and the accounts/transfers pages are one section with two tabs.
  if (href === "/wallet") return WALLET_ROUTES.some(route => under(pathname, route));
  if (href === "/settings") return SETTINGS_ROUTES.some(route => under(pathname, route));
  if (href === "/more") return MORE_ROUTES.some(route => under(pathname, route));
  return under(pathname, href);
}

/** Tabs inside the "รายการ" section: expenses, income, and the Statement import. */
export const RECORD_LINKS = [
  // The same arrows as the dashboard's month cards and the quick-entry switch: out ↗, in ↙.
  { href: "/expenses", label: "รายจ่าย", icon: ArrowUpRightIcon },
  { href: "/incomes", label: "รายรับ", icon: ArrowDownLeftIcon },
  { href: "/statements", label: "นำเข้า Statement", icon: UploadIcon },
];

/** Page title shared by both pages of the "บัญชีและบัตร" section. */
export const WALLET_TITLE = "บัญชีและบัตร";

/** Tabs inside the "บัญชีและบัตร" section: the cards, and the accounts / transfers page. */
export const WALLET_LINKS = [
  { href: "/wallet", label: "บัตรของฉัน" },
  { href: "/accounts", label: "จัดการบัญชีและเงินโอน" },
];

export type AddAction = { href: string; label: string };

/** Where the mobile + button goes: the page's own add form (?add=1) where it has one, else quick entry on the dashboard. */
const ADD_ACTIONS: Record<string, AddAction> = {
  "/expenses": { href: "/expenses?add=1", label: "เพิ่มรายจ่าย" },
  "/incomes": { href: "/incomes?add=1", label: "เพิ่มรายรับ" },
  "/bills": { href: "/bills?add=1", label: "เพิ่มบิลประจำ" },
  "/budgets": { href: "/budgets?add=1", label: "เพิ่มงบประมาณ" },
  "/goals": { href: "/goals?add=1", label: "เพิ่มเป้าหมายออม" },
  "/wallet": { href: "/accounts?add=1", label: "เพิ่มบัญชี" },
  "/accounts": { href: "/accounts?add=1", label: "เพิ่มบัญชี" },
};
export const QUICK_ENTRY_ACTION: AddAction = { href: "/#quick-entry", label: "เพิ่มรายการ" };

export function addAction(pathname: string): AddAction {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  // A single card's page (/wallet/[id]) adds an account like the list does.
  return ADD_ACTIONS[path.startsWith("/wallet/") ? "/wallet" : path] ?? QUICK_ENTRY_ACTION;
}
