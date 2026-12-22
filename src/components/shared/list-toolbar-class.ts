/**
 * Layout for every DataTableToolbar above a list. The design system gives each control a fixed width, so a row that
 * overflows dropped one filter at the start and pushed the account filter to the far end, and it has no prop for this.
 * - Phones: the search field takes a row of its own.
 * - sm and up: one grid, so every control has the same width and a second row lines up under the first. The active-filter
 *   tags are hidden, since the dropdowns themselves are on screen.
 */
export const LIST_TOOLBAR_CLASS = [
  "mb-4 max-sm:[&>div:first-child>div:first-child]:basis-full",
  "sm:[&>div:first-child]:grid sm:[&>div:first-child]:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]",
  // The search wrapper, each filter and the actions slot (with the control inside it) fill their grid cell.
  "sm:[&>div:first-child>div]:max-w-none sm:[&>div:first-child>div]:ms-0 sm:[&_[data-slot=data-table-toolbar-filter]]:w-full",
  "sm:[&>div:first-child>div:last-child>:first-child]:w-full",
  "sm:[&_[data-slot=data-table-toolbar-active]]:hidden",
].join(" ");
