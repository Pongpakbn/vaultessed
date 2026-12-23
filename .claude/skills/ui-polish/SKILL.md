---
name: ui-polish
description: UI rules for vaultessed (dialogs, number inputs, calendar, semantic tokens, account scope, nested interactive elements). Use when building or reviewing any UI change in this project.
---

# vaultessed UI polish rules

- **Dialog**: split an outer `overflow-hidden` (rounded corners) from an inner scroll area
  (`overflow-y-auto overscroll-contain min-h-0 flex-1`). The close button stays outside the scroll area so it does
  not scroll away, and the scrollbar never touches the rounded corner. See `src/components/ui/dialog.tsx`.
- **Number inputs**: the native spin buttons are hidden globally (`globals.css`). Still set
  `inputMode="decimal"` or `"numeric"` on money and count fields.
- **Calendar**: the design system's `Calendar` has no `fixedWeeks` prop and draws 4 to 6 week rows, so
  `globals.css` gives its `tbody` the height of six rows to stop the popover jumping when the month changes. Remove
  that rule when the design system adds the option.
- **Colours**: semantic tokens from `@pongpakbn/tokens` only. No hard-coded colours, no emoji. Check contrast in
  Light and Dark (`src/styles/contrast.test.ts`, `design-rules.test.ts`). Do not restyle design-system components
  through `className` (the `wds/*` lint rules forbid it); ask for a variant instead. Active states should be surface +
  border, never a blurred shadow (nearly invisible in Dark). `SidebarItem` takes no className, so its active
  look is a global rule in `globals.css` (an inset 1px ring in `--wds-color-border-subtle`), as is the borderless
  phone header.
- **Account scope** is local to each page: a card is `/wallet/[id]`, a list filter is `?account=`. Do not carry it
  across pages or store it, and always validate it: an unknown id shows an empty state with a way back (card page) or
  falls back to a sensible default and says so. Switch cards in place with `router.replace`, never `push`.
- **No nested interactive elements**: never a `<button>` inside an `<a>`. Wrap only the info side in the link and
  put the action menu beside it as a sibling.
- **Loading before empty**: an empty state is a claim about the user's data, so draw it only once the answer is in and
  really is empty. Until then show `ListLoadingCard` / `ListLoadingRows` (`src/components/shared/list-page.tsx`), and a
  failed load shows `ListErrorCard`, never an empty state. A list with a `?month=` filter uses `useNewestMonth`, whose
  status stays "loading" while it looks for the newest month with rows.
