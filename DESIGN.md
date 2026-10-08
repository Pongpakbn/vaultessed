---
version: alpha
name: vaultessed-design
description: Design language for the vaultessed Thai personal-finance dashboard. Structure borrowed from the Stripe-inspired DESIGN-stripe.md analysis, adapted to this product - friendly indigo brand on cool slate neutrals, four semantic colors for money meaning, Inter for Latin and digits, DB Heavent for Thai, soft rounded rectangles (not pills), and a cool blue-tinted card shadow. Source of truth for values is src/styles/tokens.css; this file records intent and the reasoning behind each deviation from the Stripe reference.

colors:
  primary: "#635bff"
  primary-dark: "#4f46e5"   # hover
  primary-press: "#4338ca"  # active / pressed
  primary-soft: "#eef2ff"   # tinted fills, active states
  on-primary: "#ffffff"
  canvas: "#f8fafc"         # app background
  surface: "#ffffff"        # cards, popovers, sidebar
  muted: "#f1f5f9"          # table headers, hovers
  hairline: "#e2e8f0"
  ink: "#0f172a"
  ink-secondary: "#334155"
  ink-mute: "#5e6e83"       # >= 4.5:1 on muted
  success: "#16a34a"
  success-soft: "#dcfce7"
  success-strong: "#166534"
  warning: "#d97706"
  warning-soft: "#fef3c7"
  warning-strong: "#92400e"
  danger: "#dc2626"
  danger-soft: "#fee2e2"
  danger-strong: "#991b1b"
  info: "#0284c7"
  info-soft: "#e0f2fe"
  info-strong: "#075985"

typography:
  font-latin: "Inter (digits and Latin)"
  font-thai: "DB Heavent (U+0E00-0E7F only), size-adjust 115%"
  weights: "400 regular, 500 medium, 700 bold (600 resolves to bold)"
  numeric-feature: "tabular-nums on every money / count cell"

rounded:
  button: 12px
  card: 16px

spacing:
  base: 4px   # Tailwind scale; Stripe reference scale is 2/4/8/12/16/24/32/64

elevation:
  card: "0 1px 2px rgb(0 55 112 / 0.04), 0 1px 3px rgb(0 55 112 / 0.08)"
  emphasis: "0 6px 16px rgb(99 91 255 / 0.32)"

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    hover: "{colors.primary-dark}"
    pressed: "{colors.primary-press}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.button}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    shadow: "{elevation.card}"
    border: "1px {colors.hairline}"
---

## Overview

A calm, trustworthy money dashboard. One indigo accent on cool slate neutrals; color carries financial meaning (income, near-budget, over-budget, info) through a fixed semantic palette. The visual structure follows the Stripe-style reference (single-accent CTAs, hairline borders, light cool shadows, tabular figures for money) but the shapes and typography are tuned for a Thai-language, mobile-first personal tool.

Everything resolves back to `src/styles/tokens.css`. Components consume tokens through the Tailwind theme mapped in `src/app/globals.css`; never hard-code hex values in components.

## Stripe reference: what we adopted, kept, and rejected

Reference: `DESIGN-stripe.md` (a third-party "inspired by Stripe" analysis, not official Stripe tokens).

### Adopted
| Item | Change | Where |
|---|---|---|
| Cool blue-tinted card shadow | `--elevation-card` moves from slate `rgb(15 23 42 / ...)` to `rgb(0 55 112 / ...)` (the reference's shadow-blue), same two-layer structure | `tokens.css` |
| Pressed state for primary | New `--brand-primary-press: #4338ca`, applied as `active:` on the default button. Buttons previously had hover only | `tokens.css`, `globals.css`, `ui/button.tsx` |
| Tabular figures for money | Already in place (`tabular-nums`, 23 uses); keep it mandatory for every money / count cell | components |

### Kept as-is (deliberate deviations)
| Item | Stripe reference | Ours | Reason |
|---|---|---|---|
| Primary color | `#533afd` | `#635bff` | Contrast of white text and `primary-soft` was verified in the accessibility pass; moving the hue means re-checking both. Deferred, not rejected |
| Buttons | pill (9999px) | 12px radius | Inputs and cards are 12-16px; pill buttons would be the only pill shape |
| Card radius / padding | 12px / 32px | 16px / 16px | Denser, phone-first layout |
| Semantic palette | none (ruby is decoration) | success / warning / danger / info x base / soft / strong | A finance app needs status colors |
| Gradient mesh hero | signature | not used | Marketing device; the app uses a faint top grid instead (`--grid-*`) |

### Rejected
| Item | Reason |
|---|---|
| Weight 300 for display and body | Thin Thai glyphs at small sizes read poorly, especially on phones |
| Negative letter-spacing on headings | Tuned for Latin; tightening Thai tone marks and vowels causes collisions |
| Sohne | Proprietary, not needed |

## Colors

Brand: `primary` for the single filled CTA per area, links, and active nav. `primary-dark` on hover, `primary-press` while pressed, `primary-soft` for tinted fills and selected states. Do not use primary as body text color.

Semantic (each has base / soft / strong):
- base: bars, icons, borders (>= 3:1 on white)
- soft: badge and tinted backgrounds
- strong: text on soft backgrounds (>= 4.5:1)

Meanings: success = income, within budget, confirmed; warning = pending review, budget nearly full; danger = over budget, delete, errors; info = neutral notices. Never rely on color alone for status; pair it with a label or icon.

## Typography

- Latin and digits: Inter. Thai: DB Heavent, restricted to the Thai block with `unicode-range: U+0E00-0E7F`, so digits and money always render in Inter.
- DB Heavent runs visually small; `size-adjust: 115%` brings it level with Inter. Re-check dense tables after any change to this value.
- Available weights are 400, 500, 700 (no semibold; `font-semibold` renders bold).
- Money and numeric cells use `tabular-nums`.
- DB Heavent is a commercial font (DB Type). The files in `src/fonts/db-heavent/` need a license that covers web embedding.

## Layout and shape

- Spacing follows the Tailwind 4px scale.
- Radius: buttons 12px, cards and dialogs 16px (`--radius-base`, `--radius-card`).
- Content area has a faint 32px grid that fades out after 32rem from the top.
- Touch targets: controls grow to 44px on coarse pointers (`pointer-coarse:h-11`).

## Elevation

| Level | Treatment | Use |
|---|---|---|
| 0 | flat | default surface |
| 1 | `--elevation-card` (blue-tinted, two layers) | cards |
| 2 | `--elevation-emphasis` (indigo glow) | hero card only |

## Motion

Fast and without bounce: 120ms / 160ms, `cubic-bezier(0.2, 0, 0, 1)`.

## Do's and Don'ts

Do
- Reserve the filled primary button for one action per area.
- Use semantic tokens (`bg-success-soft text-success-strong`), not raw colors.
- Render money with `tabular-nums` and keep it in Inter.
- Re-run contrast checks when changing any brand or semantic token.

Don't
- Don't hard-code hex values or shadow colors in components.
- Don't use weight 300 or negative tracking on Thai text.
- Don't introduce a pill button shape.
- Don't use primary as a body-text color.
