# vaultessed design

The visual language is the **Workspace Design System** (`workspace-design-system`, packages named
`@pongpakbn/*`). This repo does not define its own tokens or primitives any more.

The packages are installed from GitHub Packages (private, `https://npm.pkg.github.com`). The committed
`.npmrc` maps the `@pongpakbn` scope to that registry; installing needs a GitHub token with
`read:packages`: in `~/.npmrc` locally (`//npm.pkg.github.com/:_authToken=<token>`), and as
`NODE_AUTH_TOKEN` in CI (`GH_PACKAGES_TOKEN` secret, falling back to `GITHUB_TOKEN`) and on Vercel.
Renovate (`renovate.json`, preset from the design system repo) opens the update PRs.

- **Tokens**: `@pongpakbn/tokens` (base, brand `mono`, Thai locale) imported in `src/app/globals.css`.
  `<html>` carries `data-brand="mono"` and `data-theme="light|dark"`; `ThemeProvider` keeps it in step with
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

Changes to the look of a shared component belong in the design system repo, not here.
