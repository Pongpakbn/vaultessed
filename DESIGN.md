---
version: beta
name: vaultessed-design
description: Design language for the vaultessed Thai personal-finance dashboard and its LINE bot. A Stripe-style indigo brand shared with the LINE Flex buttons, cool slate neutrals with a navy ink, a separate green for success and income, coral for expense and danger, amber for warning, blue for info. Inter for Latin and digits, DB Heavent for Thai. 8px buttons and fields, pill badges and switches, 16px cards, soft ink-tinted shadows. Values live in src/styles/tokens/; this file records intent.

colors:
  indigo-500: "#635bff"      # brand, filled CTA (white text 4.70:1), focus ring, links
  indigo-600: "#5146e0"      # CTA hover; = LINE brand button
  indigo-700: "#4338c4"      # CTA pressed, brand text on tints
  indigo-50: "#f4f3ff"       # selected and tinted fills
  green-500: "#1f9d55"       # success base, income; = LINE emerald
  green-700: "#0e6245"       # success text; = LINE emeraldInk
  green-100: "#cbf4c9"
  green-50: "#effbee"        # success soft (status badge fill)
  neutral-0: "#ffffff"       # surfaces: cards, popovers
  neutral-50: "#f6f9fc"      # app canvas; = LINE pill
  neutral-100: "#e9eef5"     # muted fill, hairline, disabled fill; = LINE hairline
  neutral-200: "#d5dce8"     # input border, secondary hover
  neutral-400: "#8792a2"     # disabled text
  neutral-500: "#697386"     # = LINE slate
  neutral-600: "#4f5b76"     # muted text (5.83:1 on neutral-100)
  neutral-700: "#3c4a63"     # secondary text
  neutral-900: "#0a2540"     # navy ink; = LINE ink; dark-mode cards
  neutral-950: "#05172a"     # dark-mode canvas
  coral-100: "#fde7e2"       # = LINE coralSoft
  coral-50: "#fff4f2"        # danger soft (status badge fill)
  coral-500: "#e0472f"       # danger base, expense; = LINE coral
  coral-700: "#b8361f"       # danger text, destructive; = LINE coralInk
  amber-100: "#fff1cf"
  amber-500: "#d97706"       # warning base; = LINE amber
  amber-700: "#9a5016"
  blue-100: "#ddedff"
  blue-500: "#2279dc"        # info base
  blue-700: "#22539c"

typography:
  font-latin: "Inter (digits and Latin)"
  font-thai: "DB Heavent (U+0E00-0E7F only), size-adjust 130%"
  weights: "400 regular, 500 medium, 700 bold (600 resolves to bold)"
  display: "48-64px / 1.15 / 700"
  h1-h6: "40 / 32 / 28 / 24 / 20 / 18px, 700"
  body: "18 / 16 / 16 / 14px, 400 (lg / md / sm / xs)"
  label: "18 / 16 / 14 / 12px, 700 (lg / md / sm / xs)"
  overline: "13px / 700 / 0.08em tracking, uppercase, Latin only"
  numeric-feature: "tabular-nums on every money and count cell"

rounded:
  tag: 4px
  control: 8px    # buttons at every size, inputs, textareas, select triggers and their lists
  popover: 12px   # date picker, badges
  card: 16px
  pill: pill      # switches, progress

spacing:
  base: 4px

elevation:
  card: "--shadow-sm (two layers, neutral-900 at 4% and 6%)"
  emphasis: "--shadow-brand (indigo-500 at 30%), hero card only"

components:
  button-primary:
    backgroundColor: "{colors.indigo-500}"
    hover: "{colors.indigo-600}"
    pressed: "{colors.indigo-700}"
    textColor: "{colors.neutral-0}"
    rounded: "{rounded.control}"
  button-disabled:
    backgroundColor: "{colors.neutral-100}"
    textColor: "{colors.neutral-400}"
    cursor: not-allowed
  card:
    backgroundColor: "{colors.neutral-0}"
    rounded: "{rounded.card}"
    shadow: "{elevation.card}"
    border: "1px {colors.neutral-100} ring"
---

## Current web direction — 7 November 2026

The web experience now prioritizes quick recording. `/` is **บันทึกวันนี้** with an inline expense/income form, today's expenses, and a secondary financial overview. `/reports` owns the month selector and historical charts; current bills and safe-to-spend stay on Today. The four primary destinations are Today, Records, Financial plan, and Reports. Records groups expenses, incomes, accounts/transfers, and SCB import. Financial plan groups bills/installments, budgets, and financial settings. Existing deep links remain valid.

The web uses a teal brand ramp, self-hosted Noto Sans Thai with Inter numerals, flat surfaces, and restrained borders. Remove decorative grids, glowing summary cards, and money illustrations from the main workflow. LINE retains its original palette. Text fields and select triggers have a 44px minimum height. Category reports use directly labeled horizontal bars instead of a donut legend. The older sections below document the previous visual direction; this section and the current token files take precedence for web work.

Demo records are shared in memory across Today, Records, and Reports, and reset on reload. They never write to Supabase. Real saves continue through the authenticated data layer. Unknown occurrence times remain unknown rather than being inferred from the moment of recording.

## 1. Brand context (previous direction)

vaultessed is a Thai-language personal-finance web app. People log income and expenses, track recurring bills and monthly budgets, and check a safe-to-spend figure before their next payday. A LINE bot is the second front door. It records expenses from chat messages and slip photos, sends Flex message receipts and reminders, and has a rich menu (`docs/richmenu-preview.jpg`) built around a sugar-glider mascot on a mint background.

The web app and the bot share one palette. The green, indigo, coral, amber, and neutral ramps are pinned to the Flex colors in `src/lib/line/messages.ts`, and `src/styles/tokens.test.ts` fails if either side drifts.

The tone is calm and trustworthy. Color carries money meaning and nothing else, so a screen with no status to report is mostly white, navy ink, and one indigo action.

## 2. Content fundamentals

- Thai first. Every label, button, message, and empty state is Thai. Latin appears for brand names, product terms the user already reads in English (LINE, Dashboard), and the Latin overline.
- Money is `฿` plus thousands separators and two decimals, rendered by `formatCurrency` in `src/lib/format.ts`. Amounts use `tabular-nums` so columns line up.
- Signed amounts use `SignedAmount` (`src/components/shared/signed-amount.tsx`). It prints `+฿32,000.00` or `−฿120.00` (a true minus sign) on screen and reads "ลบ 120 บาท" to screen readers.
- Income is green (`text-success-strong`), expense is coral (`text-danger-strong`), neutral sums stay ink. Never rely on color alone; the sign, a label, or an icon carries the same meaning.
- CTAs are short imperatives: เพิ่มรายจ่าย, เพิ่มรายรับ, บันทึก, ดูทั้งหมด, ตั้งค่า. One filled primary button per area.
- No emoji in the web UI. The LINE bot uses emoji in Flex headers because chat is a different register; the web does not copy that.
- Dates use `formatDate` in `src/lib/format.ts`: Thai short month and Buddhist-era year (15 ก.ย. 2569). Date fields use `DatePicker` (`src/components/shared/date-picker.tsx`), a calendar in a popover that shows the same format and stores an ISO `YYYY-MM-DD` string. No native `<input type="date">`; it shows Gregorian years in the browser's own format.

## 3. Visual foundations

### Color

Three layers, each in one place:

1. Primitive ramps in `src/styles/tokens/colors.css`: `--indigo-*`, `--green-*`, `--neutral-*`, `--coral-*`, `--amber-*`, `--blue-*`, steps 50 to 900, plus `--neutral-0`. Components never read these.
2. Semantic aliases in the same file, named `--{role}-{tone}-{strength}-{state}`, for example `--bg-brand-strong-hover` or `--text-neutral-weak-default`. Roles are `bg`, `text`, `border`. Tones are `brand`, `neutral`, `success`, `warning`, `danger`, `info`. Strengths are `strong`, `medium`, `weak`, plus `canvas`, `surface`, and `inverse` for the neutral cases. States are `default`, `hover`, `press`, `disabled`. Only combinations something consumes are defined.
3. `src/app/globals.css` maps the aliases onto shadcn slots (`--primary`, `--muted-foreground`, ...) and Tailwind utilities (`bg-primary`, `text-success-strong`, `bg-danger-soft`, `bg-disabled`, ...). Components use only these utility names.

The ramps are OKLCH interpolations around the pinned values listed in the front matter. Decisions worth knowing:

- Indigo is the brand, tuned to Stripe's blurple. White text on `indigo-500` is 4.70:1, so filled buttons start there. Hover is 600, press is 700.
- Success is green, a ramp of its own now that the brand is indigo. Income, within budget, and confirmed all read as green, as they do in LINE. `green-500` is a mark color (3.49:1 on white); success text uses `green-700`.
- Coral is danger and expense. `coral-500` is a mark color (bars, icons, borders; 4.11:1 on white). Text in a danger color uses `coral-700` (`text-danger-strong`, `text-destructive`).
- Each status tone has three utilities. Base (`bg-success`) is for marks and must clear 3:1 on white. Soft (`bg-success-soft`, the 50 step) is a badge or tinted background. Strong (`text-success-strong`) is text and must clear 4.5:1 on white and on soft.
- Every status maps to one of five tones in `src/lib/status-tone.ts`: expense pending is warning, confirmed success, cancelled neutral; budget ok/near/over and safe-to-spend safe/caution/at-risk are success/warning/danger; a bill is danger when overdue, warning within 3 days, neutral after. `StatusBadge` (`src/components/shared/status-badge.tsx`) is the only way a tone is drawn: soft fill, strong text, no outline, and a leading dot or icon so color is never the only signal. Bars (budget progress) key their fill by the same tone.
- Neutrals are cool slate with a navy ink, the way Stripe's are, so gray sits next to the indigo. The canvas is `neutral-50`, cards are white, muted fills and hairlines are `neutral-100`. Muted text is `neutral-600`, because `neutral-500` (the LINE slate) clears 4.5:1 on white but not on the muted fill.

The contrast floors are not prose rules. `src/styles/tokens.test.ts` resolves every pair in both light and dark and fails below 4.5:1 for text and 3:1 for marks.

### Dark mode

The theme preference is `light`, `dark`, or `system`, chosen in the settings Theme card and stored in the `theme` cookie (`src/lib/theme.ts`). The root layout reads the cookie on the server and puts `light` or `dark` on `<html>`; `system` (the default) sets neither class, and the `dark` variant in `globals.css` then follows `prefers-color-scheme` live. The first paint is already in the right theme, with no inline script for the CSP to allow.

Dark mode re-points the semantic aliases in a `@variant dark` block in `colors.css`; the ramps and the components stay as they are. Every alias must appear there, and the test fails if one falls back to its light value.

- Navy, not black. The canvas is `neutral-950`, cards are `neutral-900` (the navy ink), popovers, dialogs, muted fills, and hairlines are `neutral-800`. Raised surfaces get lighter, never darker.
- No indigo step carries 4.5:1 against white text and against the navy card, so the brand fill turns light: `indigo-400` with navy text, hover `indigo-300`, press `indigo-200`. Links (`text-primary`) use the same `indigo-400`.
- Status marks step up to 400, soft fills down to 900, status text up to 300. Danger marks stay at `coral-500`: `coral-400` next to `green-400` is indistinguishable for deuteranopes, and income and expense bars sit side by side.
- Muted text is `neutral-300`; `neutral-400` misses 4.5:1 on the `neutral-800` muted fill.
- `color-scheme: dark` comes with the class, so scrollbars, date pickers, and other native controls follow.

### Typography

- Inter covers Latin and digits. DB Heavent covers only the Thai block (`unicode-range: U+0E00-0E7F`), so digits and money always render in Inter. Both are wired in `src/app/layout.tsx`.
- DB Heavent runs small; `size-adjust: 130%` brings its Thai glyphs level with Inter (measured: Thai x-height matches Inter x-height at 130%; at 115% it rendered about 10% smaller). Re-check dense tables after changing it.
- Thai needs a larger floor than Latin: its stacked vowels and tone marks stop being legible small. Primary UI text (tables, rows, forms, buttons) is 16px, secondary text is 14px, and nothing goes below 12px. Tailwind's own `text-sm` and `text-xs` are raised to 16px and 14px in `typography.css`, because most components are written with them.
- Weights are 400, 500, and 700. There is no semibold file; `font-semibold` renders bold.
- The ramp lives in `src/styles/tokens/typography.css` as Tailwind theme utilities that set size, line height, and weight together: `text-display`, `text-h1` to `text-h6`, `text-body-lg/md/sm/xs`, `text-label-lg/md/sm/xs`, `text-overline`. Headings and labels are 700.
- Page titles use `text-h4` on phones and `text-h3` from `sm`. `CardTitle` uses `text-h6`. The three stat card figures (the hero included) use `text-h3`; the safe-to-spend figure uses `text-h2`.
- No negative letter-spacing on Thai and no tracking on Thai at all; it collides stacked vowels and tone marks. Only the Latin overline is tracked (0.08em, uppercase). Line heights stay at 1.25 or more for headings for the same reason.
- `cn` (`src/lib/utils.ts`) registers the custom text and shadow names so class merging treats `text-h6` as a size. Add new names there; `src/lib/utils.test.ts` fails if you forget.

### Spacing, radius, and layout

- Spacing is Tailwind's 4px scale (`--spacing: 0.25rem`).
- Radius: small tags 4px (`rounded-xs`). Buttons at every size, inputs, textareas, select triggers, and the select list are 8px (`rounded-md`), so a button sitting next to a field has the same corner. Popovers such as the date picker and badges are 12px (`rounded-lg`), cards and dialogs 16px (`rounded-xl`). Switches and progress bars stay pills (`rounded-full`).
- Controls grow to 44px on coarse pointers (`pointer-coarse:h-11`).
- The content container is fluid up to 1440px (`max-w-page`).

### Elevation

Shadows are soft, low-contrast, and tinted with the neutral ink (`neutral-900`), never black or blue. The scale is `--shadow-xs` to `--shadow-xl` in `src/styles/tokens/spacing.css`.

| Utility | Token | Use |
|---|---|---|
| `shadow-card` | `--shadow-sm` | cards (with a `neutral-100` hairline ring, no hard border) |
| `shadow-lg` | `--shadow-lg` | the floating add button on mobile |
| `shadow-emphasis` | `--shadow-brand` (indigo glow) | the hero balance card only, one per screen |

In dark mode the navy-tinted shadows all but vanish against the navy canvas, and that is intended: elevation there comes from lighter surfaces and the hairline rings cards and popovers already carry. The indigo glow still reads.

### Backgrounds

The canvas is flat `neutral-50` with a faint 32px grid (`bg-grid-fade`) that fades out within 32rem of the top, so dense content stays clean. It echoes the dot grid behind the LINE rich menu. No gradients or mesh backgrounds in the app.

### Imagery

The sugar-glider mascot from the LINE rich menu is the only illustration style. Use it for empty states, onboarding, and LINE-facing moments, on a tinted (`indigo-50`) or white ground. The rich menu tiles use their own saturated colors per action; those belong to the illustrations and are not UI tokens.

### Motion

Fast and without bounce. Tailwind's default transition is 160ms with `cubic-bezier(0.2, 0, 0, 1)` (`--ease-standard`); dialogs use 100ms. `globals.css` flattens all animation and transition durations under `prefers-reduced-motion: reduce`.

### Interaction states

- Hover darkens one ramp step (`indigo-500` to `indigo-600`; muted fills to `neutral-200` for secondary).
- Press darkens one more (`active:bg-primary-press`, `indigo-700`).
- Focus is an indigo ring: `focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`. Links get a 2px indigo outline.
- Selected is a brand tint or fill: the active sidebar item is `bg-primary-soft text-primary-dark`; a checked switch is `bg-primary`.
- Disabled is `neutral-100` fill, `neutral-400` text, and a not-allowed cursor (`bg-disabled text-disabled-foreground`). Do not fade controls with opacity.

### Feedback

- The result of an action (saved, deleted, a server error) is a toast, sent through `notify` in `src/lib/notify.ts`. Success stays 3 seconds; an error stays 6 seconds and has a close button labelled ปิดการแจ้งเตือน.
- Toasts sit top-right on desktop and top-center on phones, clear of the bottom navigation. They are popover surfaces (`bg-popover`, hairline ring, `shadow-lg`) with the tone carried by the icon (`text-success-strong`, `text-danger-strong`), so they follow the theme with no prop of their own.
- What stays in the page: field errors under their input (with `aria-invalid` and `aria-describedby`), load failures with a retry button, the demo notice, and confirm dialogs. A toast is for something that just happened, never for a state the page is still in.

## 4. Iconography

- lucide-react for every UI glyph. Icons inherit `currentColor`, so they take the text color of their context.
- The one exception is the three dashboard stat cards, which carry 3D illustrations from [thiings.co](https://www.thiings.co/things) (`public/icons/money-bag.webp`, `money.webp`, `money-wings.webp`, 128px). Use thiings only for stat illustrations like these, never as UI glyphs.
- Stroke 1.5 to 2px. Lucide's default is 2px; keep it unless an icon sits beside large display text.
- Default size is 16px inside controls (`size-4`), 20px in the mobile tab bar (`size-5`).
- No emoji and no Unicode symbols as icons in the web UI.
- Status icons pair with a label. The safe-to-spend badge shows its icon next to the status text.

## 5. Index

| Path | What it holds |
|---|---|
| `src/styles/tokens/colors.css` | Primitive color ramps and semantic aliases |
| `src/styles/tokens/typography.css` | Font stacks and the type ramp as Tailwind text utilities |
| `src/styles/tokens/spacing.css` | Spacing base, radius scale, shadow scale, motion, layout, grid |
| `src/app/globals.css` | shadcn slots and Tailwind color utilities mapped onto the aliases; base layer; reduced motion |
| `src/components/ui/` | shadcn base-nova primitives on `@base-ui/react` (button, badge, card, input, select, switch, progress, ...) |
| `src/lib/utils.ts` | `cn` configured with the custom theme scales |
| `src/lib/chart-theme.ts` | Chart colors as CSS variables, so charts follow the theme |
| `src/lib/notify.ts`, `src/components/ui/sonner.tsx` | Toast helper (durations) and the unstyled Sonner toaster drawn with tokens |
| `src/lib/theme.ts`, `src/components/providers/theme-provider.tsx` | Theme preference, its cookie, and the `<html>` class |
| `src/lib/line/messages.ts` | LINE Flex palette, the source the ramps were pinned to |
| `src/app/(app)/design-system/page.tsx` | `/design-system` specimen, signed-in, not in the nav; driven by `src/components/design-system/registry.ts` |
| `src/styles/tokens.test.ts` | Contrast floors, chart and LINE sync, specimen registry coverage |
| `src/styles/design-rules.test.ts` | Components and pages use tokens only: no hex, no raw Tailwind palette colors, no font sizes outside the type ramp, no opacity-faded disabled states |

### Charts

`src/lib/chart-theme.ts` is the only place charts get colors. Every value is a CSS variable (`var(--primary)`, `var(--chart-3)`): SVG presentation attributes and inline styles resolve them, so a theme switch, including an OS switch under `system`, repaints charts without a re-render. Income, expense, and the budget status bars use the success, warning, and danger base tokens; the single-series accent is `--primary`. Tooltip rows use text ink, not the series color.

The categorical palette is indigo, orange, sky, gold, teal, raspberry in that fixed order, as `--chart-1` to `--chart-6` in `globals.css`. The dark set is the same hues re-stepped for the navy card (`#0a2540`) and passes the dataviz palette validator in dark mode: adjacent pairs and every slot against slot 1 (a donut's last slice touches its first), worst CVD Delta E 9.6. The light set is unchanged; the current validator flags it (teal chroma 0.086, teal next to raspberry at CVD Delta E 5.6), which the visible legend and amounts list mitigate.

### Licensing

DB Heavent is a commercial font (DB Type). The files in `src/fonts/db-heavent/` need a license that covers web embedding.
