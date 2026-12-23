# vaultessed design

The visual language is the **Workspace Design System** (`workspace-design-system`, packages named
`@pongpakbn/*`). This repo does not define its own tokens or primitives any more.

The packages are installed from GitHub Packages (private, `https://npm.pkg.github.com`). The committed
`.npmrc` maps the `@pongpakbn` scope to that registry and holds no token. Where the token comes from:

- Local: a GitHub token with `read:packages` in `~/.npmrc` (`//npm.pkg.github.com/:_authToken=<token>`).
- CI: no personal token. Each `@pongpakbn/*` package grants this repo Actions access (Read), so the
  workflow's `GITHUB_TOKEN` installs them (a `GH_PACKAGES_TOKEN` secret is used instead if one is set).
- Vercel: an `NPM_RC` environment variable (Production and Preview) holding a whole `.npmrc`; see
  `DEPLOY.md`. Vercel does not read `NODE_AUTH_TOKEN`.

Dependabot (`.github/dependabot.yml`) opens weekly update PRs: `@pongpakbn/*` as one grouped PR with no
release-age wait, everything else after a 3-day wait, majors one PR per package. It reads GitHub Packages
with its own token through the same Actions access. Nothing merges itself: a push to master deploys to
production, so a person merges after checking the Vercel preview.

- **Tokens**: `@pongpakbn/tokens` (base, brand `default`, Thai locale) imported in `src/app/globals.css`.
  `<html>` carries `data-brand="default"` and `data-theme="light|dark"`; `ThemeProvider` keeps it in step with
  the saved choice (light, dark or system).
- **Components**: `@pongpakbn/ui`. The files in `src/components/ui/` are thin adapters that keep the
  props the app already uses (Button variants, Select composition, Dialog) and render the design system's
  component. Table, Pagination, DatePicker (with its calendar) and SegmentedControl come from the design
  system, and so do Label and Table. Card renders the design system's Card and keeps the app's spacing
  contract and a header action slot (`CardAction`) on top.
- **Icons**: `@pongpakbn/icons`. Directional icons the set lacks (trend and diagonal arrows) are in
  `src/components/shared/app-icons.tsx`.
- **Fonts**: `@pongpakbn/fonts` (Inter + Noto Sans Thai).
- **Charts**: colors come from the chart tokens (`src/lib/chart-theme.ts`).
- **Rules**: no emoji (use icons), no raw hex or palette colors, type through the `text-heading-*`,
  `text-body-*`, `text-label-*`, `text-caption` utilities. `src/styles/design-rules.test.ts` enforces them.

## Hierarchy, contrast and states

- **One primary button per page.** The page's main action (usually the header "add" button) is the
  primary variant (`<Button>`). Everything else is `outline`: section actions, card actions, and the
  action in an empty state when the header already has the primary button. Dialogs count as their own
  page, so a dialog has one primary button too. Sources: GOV.UK ("Avoid using multiple default buttons on a
  single page"), Atlassian ("Only include one primary button or call to action (CTA) in a page or area"),
  IBM Carbon ("Each page should have only one primary button").
- **Contrast in both themes.** Text is at least 4.5:1, and UI components and selected-state indicators at
  least 3:1 (WCAG 2.2, 1.4.3 and 1.4.11), in light **and** dark. A token pair that only looks right in
  light mode fails. `src/styles/contrast.test.ts` checks the pairs the app relies on, from the real
  `default` brand tokens, in both themes.
- **State is never shown by color alone.** A selected segment, tab or filter has to differ by more than
  a slightly lighter label. A shadow does not count in dark mode, because it is barely visible there.
  This is why `SegmentedControl` uses the design system's `solid` variant: in dark mode `subtle` puts
  `#262626` on `#171717` (1.18:1).
- **Color is the variant, never a hard-coded value.** "Black" means primary, which is white in dark mode.
  Change emphasis with the variant, not with `bg-*` overrides.
- **Every data view designs all of its states**: loading, empty, error, and partial (some data loaded,
  some failed). An empty state names what is missing and links to the task that fills it.
- **An empty state is `EmptyState` on exactly one surface.** On a bare page, wrap it in a `Card`. A card
  section, chart or dialog is already that surface, so add no card or box inside it, and use `size="sm"`
  there. A field hint or a single value ("not set") is plain text, not an empty state.

Changes to the look of a shared component belong in the design system repo, not here.

## Feedback: which component when

| Situation | Use | Notes |
|---|---|---|
| The result of an action (saved, deleted, a server error) | Toast, through `notify` (`src/lib/notify.ts`) | Top right (full width at the top on phones). Never the only place a failure is explained when the user must act on it. |
| A field error, a page that failed to load, a warning that must stay visible | Inline `Alert` or the field's error text | Stays until the cause is fixed; a toast would disappear. |
| Before something that cannot be undone (delete, cancel a transfer, clear a balance) | Confirmation dialog (`useConfirmedAction`, `AlertDialog`) | Says what will happen in the description; the confirm button is `destructive` when data goes away. |
| Adding or editing a thing (account, transfer, plan, goal) | Dialog with a form | One primary button (save, `default`) and a `ghost` cancel. In `DialogFooter` / `AlertDialogFooter` the pair is right-aligned `[ยกเลิก, ยืนยัน]` and stacks confirm-over-cancel on phones; a single auxiliary action (delete, a link) takes `sm:mr-auto`. Use `ConfirmActionDialog` for non-destructive confirms and `ConfirmDeleteDialog` (`destructive`) when data goes away. Not an inline form in the page. |
| A short status after a write on the page itself | `ActionFeedback` | Only where the page already uses it; new work uses a toast. |
