export type Crumb = { label: string; href?: string };

/** Page titles by route. */
const TITLES: Record<string, string> = {
  "/": "Overview",
  "/expenses": "Expenses",
  "/incomes": "Income",
  "/calendar": "Calendar",
  "/statements": "Import statement",
  "/wallet": "Accounts & cards",
  "/accounts/transfers-review": "Check transfers",
  "/bills": "Bills",
  "/budgets": "Budgets",
  "/goals": "Savings goals",
  "/reports": "Reports",
  "/settings": "Settings",
  "/settings/security": "Security",
  "/settings/finance": "Finances",
  "/settings/appearance": "Appearance",
  "/settings/about": "About",
  "/balance-review": "Balance check",
  "/more": "More",
};

/**
 * What a page sits under: always another page, never a sidebar group label. "Planning" groups bills, budgets and goals in
 * the sidebar, but รายงาน, ตั้งค่า and ภาพรวม have no group, so a group crumb would show for some pages and not others;
 * those pages are one level and show no trail. A parent that is itself a route links back up.
 */
const GROUP_RECORDS: Crumb = { label: "Transactions", href: "/expenses" };
const PARENTS: Record<string, Crumb | string> = {
  "/expenses": GROUP_RECORDS,
  "/incomes": GROUP_RECORDS,
  "/calendar": GROUP_RECORDS,
  "/statements": GROUP_RECORDS,
  "/accounts/transfers-review": "/wallet",
  "/balance-review": "/settings",
  "/settings/security": "/settings",
  "/settings/finance": "/settings",
  "/settings/appearance": "/settings",
  "/settings/about": "/settings",
};

/**
 * The trail for the top bar, from a pathname: the section, then the page. Every crumb but the last links up; the last is
 * the current page. A page with no known title falls back to its nearest listed parent path, else an empty trail.
 */
export function breadcrumbsFor(pathname: string): Crumb[] {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;

  // /wallet/[id]: the card list, then the one card (its name is on the page itself).
  if (path.startsWith("/wallet/")) return [{ label: TITLES["/wallet"], href: "/wallet" }, { label: "Card details" }];

  const title = TITLES[path];
  if (!title) {
    const parentPath = path.slice(0, path.lastIndexOf("/")) || "/";
    if (parentPath === path || parentPath === "/") return [];
    return breadcrumbsFor(parentPath).map((crumb, index, all) => (index === all.length - 1 ? { label: crumb.label, href: parentPath } : crumb));
  }

  const parent = PARENTS[path];
  if (!parent) return [{ label: title }];
  if (typeof parent === "string") return [...breadcrumbsFor(parent).map((crumb, index, all) => (index === all.length - 1 ? { label: crumb.label, href: parent } : crumb)), { label: title }];
  return [parent, { label: title }];
}
