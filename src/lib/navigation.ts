import { CalendarClockIcon, CalendarIcon, CardsIcon, FlagIcon, HomeIcon, ListIcon, MoreHorizontalIcon, SettingsIcon, SignalIcon, TagsIcon, UploadIcon, type IconProps } from "@pongpakbn/icons";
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
 * (Overview · Transactions · Accounts & cards); the planning block (no label, like the others), Reports and Settings follow.
 */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Overview", icon: HomeIcon },
  { href: "/expenses", label: "Transactions", icon: ListIcon },
  { href: "/wallet", label: "Accounts & cards", icon: CardsIcon },
];

/** Desktop sidebar, the planning block: bills, budgets and goals. */
export const PLAN_NAV_ITEMS: NavItem[] = [
  { href: "/bills", label: "Bills", icon: CalendarClockIcon },
  { href: "/budgets", label: "Budgets", icon: TagsIcon, description: "Set a limit per category and see what is left" },
  { href: "/goals", label: "Savings goals", icon: FlagIcon, description: "What you want to save, and how much a month" },
];

/** Desktop sidebar, after the plan group. */
export const REPORTS_NAV_ITEM: NavItem = { href: "/reports", label: "Reports", icon: SignalIcon, description: "Monthly summaries and trends" };

export const SETTINGS_NAV_ITEM: NavItem = { href: "/settings", label: "Settings", icon: SettingsIcon, description: "Profile, security, actual balance and payday cycle" };

/** Mobile "More" page: everything that is not a bottom tab. */
export const MORE_ITEMS: NavItem[] = [
  { href: "/wallet", label: "Accounts & cards", icon: CardsIcon, description: "See accounts as cards, manage accounts and transfers" },
  ...PLAN_NAV_ITEMS.filter(item => item.href !== "/bills"),
  REPORTS_NAV_ITEM,
];

/** Mobile bottom bar: two tabs each side of the add button. */
export const MOBILE_TABS: NavItem[] = [
  { href: "/", label: "Overview", icon: HomeIcon },
  { href: "/expenses", label: "Transactions", icon: ListIcon },
  { href: "/bills", label: "Bills", icon: CalendarClockIcon },
  { href: "/more", label: "More", icon: MoreHorizontalIcon },
];

const RECORD_ROUTES = ["/expenses", "/incomes", "/calendar", "/statements"];
// /balance-review checks rows against the balance set in Settings > Finances, so it belongs to settings.
const WALLET_ROUTES = ["/wallet", "/accounts"];
const SETTINGS_ROUTES = ["/settings", "/balance-review"];
const MORE_ROUTES = ["/more", "/wallet", "/budgets", "/reports", "/goals", "/balance-review", "/accounts", "/settings"];

const under = (pathname: string, route: string) => pathname === route || pathname.startsWith(`${route}/`);

/** "/" is active only on exact match; other routes match by prefix. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/expenses") return RECORD_ROUTES.some(route => under(pathname, route));
  // The wallet page (cards and account management) and the transfer review are one section.
  if (href === "/wallet") return WALLET_ROUTES.some(route => under(pathname, route));
  if (href === "/settings") return SETTINGS_ROUTES.some(route => under(pathname, route));
  if (href === "/more") return MORE_ROUTES.some(route => under(pathname, route));
  return under(pathname, href);
}

/** Tabs inside the "Transactions" section: expenses, income, the cash flow calendar, and the Statement import. */
export const RECORD_LINKS = [
  // The same arrows as the dashboard's month cards and the cash form: out ↗, in ↙.
  { href: "/expenses", label: "Expenses", icon: ArrowUpRightIcon },
  { href: "/incomes", label: "Income", icon: ArrowDownLeftIcon },
  { href: "/calendar", label: "Calendar", icon: CalendarIcon },
  { href: "/statements", label: "Import statement", icon: UploadIcon },
];

/** Page title shared by both views of the "Accounts & cards" page. */
export const WALLET_TITLE = "Accounts & cards";

export type AddAction = { href: string; label: string };

/**
 * On every page without an add form of its own: cash never shows up in a statement, so it is typed in (first), and bank
 * rows come from the statement import.
 */
const RECORD_ADD_ACTIONS: AddAction[] = [
  { href: "/expenses?add=1", label: "Add cash expense" },
  { href: "/statements", label: "Import statement" },
];

/** Pages where the mobile + button goes straight to their own add form (?add=1). */
const OWN_ADD_ACTIONS: Record<string, AddAction> = {
  "/bills": { href: "/bills?add=1", label: "Add recurring bill" },
  "/budgets": { href: "/budgets?add=1", label: "Add budget" },
  "/goals": { href: "/goals?add=1", label: "Add savings goal" },
  "/wallet": { href: "/wallet?view=manage&add=1", label: "Add account" },
};

/** What the mobile + button offers: one action is followed at once, more than one is a choice. */
export function addActions(pathname: string): AddAction[] {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  // A single card's page (/wallet/[id]) adds an account like the list does.
  const own = OWN_ADD_ACTIONS[path.startsWith("/wallet/") ? "/wallet" : path];
  return own ? [own] : RECORD_ADD_ACTIONS;
}
