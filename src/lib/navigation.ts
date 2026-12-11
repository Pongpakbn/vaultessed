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

/** Desktop sidebar, main group. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "ภาพรวม", icon: HomeIcon },
  { href: "/wallet", label: "กระเป๋าบัตร", icon: CardsIcon },
  { href: "/expenses", label: "รายการ", icon: ListIcon },
  { href: "/bills", label: "บิล", icon: CalendarClockIcon },
  { href: "/budgets", label: "งบประมาณ", icon: TagsIcon },
  { href: "/reports", label: "รายงาน", icon: SignalIcon },
];

/** Desktop sidebar, "plan and data" group; also listed on the mobile More page. */
export const SECONDARY_NAV_ITEMS: NavItem[] = [
  { href: "/goals", label: "เป้าหมายออม", icon: FlagIcon, description: "ยอดที่อยากเก็บ และเดือนละเท่าไร" },
  { href: "/statements", label: "นำเข้า Statement", icon: UploadIcon, description: "อ่าน PDF จาก SCB EASY" },
];

export const SETTINGS_NAV_ITEM: NavItem = { href: "/settings", label: "ตั้งค่า", icon: SettingsIcon, description: "โปรไฟล์ ความปลอดภัย ยอดเงินจริง และรอบเงินเดือน" };

/** Mobile "More" page: everything that is not a bottom tab. */
export const MORE_ITEMS: NavItem[] = [
  { href: "/wallet", label: "กระเป๋าบัตร", icon: CardsIcon, description: "ดูบัญชีเป็นบัตร เลือกบัตรให้ทุกหน้าตาม" },
  { href: "/budgets", label: "งบประมาณ", icon: TagsIcon, description: "ตั้งงบรายหมวด ดูว่าเหลือเท่าไร" },
  { href: "/reports", label: "รายงาน", icon: SignalIcon, description: "สรุปรายเดือนและแนวโน้ม" },
  ...SECONDARY_NAV_ITEMS,
];

/** Mobile bottom bar: two tabs each side of the add button. */
export const MOBILE_TABS: NavItem[] = [
  { href: "/", label: "ภาพรวม", icon: HomeIcon },
  { href: "/expenses", label: "รายการ", icon: ListIcon },
  { href: "/bills", label: "บิล", icon: CalendarClockIcon },
  { href: "/more", label: "เพิ่มเติม", icon: MoreHorizontalIcon },
];

const RECORD_ROUTES = ["/expenses", "/incomes"];
// /balance-review checks rows against the balance set in ตั้งค่า > ข้อมูลการเงิน, so it belongs to settings.
const WALLET_ROUTES = ["/wallet", "/accounts"];
const SETTINGS_ROUTES = ["/settings", "/balance-review"];
const MORE_ROUTES = ["/more", "/wallet", "/budgets", "/reports", "/goals", "/balance-review", "/statements", "/accounts", "/settings"];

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

/** Tabs inside the "รายการ" section. */
export const RECORD_LINKS = [
  // The same arrows as the dashboard's month cards and the quick-entry switch: out ↗, in ↙.
  { href: "/expenses", label: "รายจ่าย", icon: ArrowUpRightIcon },
  { href: "/incomes", label: "รายรับ", icon: ArrowDownLeftIcon },
];

/** Tabs inside the "กระเป๋าบัตร" section: cards, and the accounts / transfers page. */
export const WALLET_LINKS = [
  { href: "/wallet", label: "กระเป๋าบัตร" },
  { href: "/accounts", label: "บัญชีและเงินโอน" },
];
