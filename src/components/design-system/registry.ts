// What the /design-system specimen renders. Names only: every value is read
// from the live CSS, so the page can't drift from the token files.
// src/styles/tokens.test.ts checks that RAMPS and ALIASES list every color
// token in src/styles/tokens/colors.css. Class names are written out in full
// so Tailwind's scanner generates them.

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

export const RAMPS = [
  { name: "teal", role: "Web brand", steps: STEPS },
  { name: "indigo", role: "Legacy / LINE brand", steps: STEPS },
  { name: "green", role: "Success, income", steps: STEPS },
  { name: "neutral", role: "Text, surfaces, borders", steps: [0, ...STEPS, 950] },
  { name: "coral", role: "Danger, expense", steps: STEPS },
  { name: "amber", role: "Warning", steps: STEPS },
  { name: "blue", role: "Info", steps: STEPS },
] as const;

export const ALIASES = {
  Background: [
    "--bg-neutral-canvas-default",
    "--bg-neutral-surface-default",
    "--bg-neutral-raised-default",
    "--bg-neutral-weak-default",
    "--bg-neutral-weak-hover",
    "--bg-neutral-weak-disabled",
    "--bg-brand-strong-default",
    "--bg-brand-strong-hover",
    "--bg-brand-strong-press",
    "--bg-brand-weak-default",
    "--bg-success-strong-default",
    "--bg-success-weak-default",
    "--bg-warning-strong-default",
    "--bg-warning-weak-default",
    "--bg-danger-strong-default",
    "--bg-danger-weak-default",
    "--bg-info-strong-default",
    "--bg-info-weak-default",
  ],
  Text: [
    "--text-neutral-strong-default",
    "--text-neutral-medium-default",
    "--text-neutral-weak-default",
    "--text-neutral-weak-disabled",
    "--text-neutral-inverse-default",
    "--text-brand-strong-default",
    "--text-brand-link-default",
    "--text-on-brand-default",
    "--text-success-strong-default",
    "--text-warning-strong-default",
    "--text-danger-strong-default",
    "--text-info-strong-default",
  ],
  Border: [
    "--border-neutral-weak-default",
    "--border-neutral-medium-default",
    "--border-brand-strong-default",
  ],
} as const;

export const TYPE_SCALE = [
  { token: "display", className: "text-display", use: "Standalone hero moments" },
  { token: "h1", className: "text-h1", use: "Standalone screens" },
  { token: "h2", className: "text-h2", use: "Safe-to-spend figure" },
  { token: "h3", className: "text-h3", use: "Page title (desktop), hero card figure" },
  { token: "h4", className: "text-h4", use: "Page title (mobile)" },
  { token: "h5", className: "text-h5", use: "Section heading" },
  { token: "h6", className: "text-h6", use: "Card title" },
  { token: "body-lg", className: "text-body-lg", use: "Lead paragraph" },
  { token: "body-md", className: "text-body-md", use: "Long-form text" },
  { token: "body-sm", className: "text-body-sm", use: "Default UI text" },
  { token: "body-xs", className: "text-body-xs", use: "Captions, helper text" },
  { token: "label-lg", className: "text-label-lg", use: "Small card title" },
  { token: "label-md", className: "text-label-md", use: "Form labels, list amounts" },
  { token: "label-sm", className: "text-label-sm", use: "Badges, table headers" },
  { token: "label-xs", className: "text-label-xs", use: "Tiny tags" },
  { token: "overline", className: "text-overline uppercase", use: "Latin section eyebrow" },
] as const;

export const SPACING_STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const;

export const RADII = [
  { token: "xs", className: "rounded-xs", use: "Small tags" },
  { token: "md", className: "rounded-md", use: "Buttons, inputs, selects, textareas" },
  { token: "lg", className: "rounded-lg", use: "Badges, popovers, icon tiles" },
  { token: "xl", className: "rounded-xl", use: "Cards, dialogs" },
  { token: "full", className: "rounded-full", use: "Switches, progress" },
] as const;

export const SHADOWS = [
  { token: "xs", className: "shadow-xs" },
  { token: "sm", className: "shadow-sm", use: "shadow-card" },
  { token: "md", className: "shadow-md" },
  { token: "lg", className: "shadow-lg", use: "Floating add button" },
  { token: "xl", className: "shadow-xl" },
  { token: "brand", className: "shadow-brand", use: "shadow-emphasis, hero card only" },
] as const;

export const BUTTON_VARIANTS = [
  "default",
  "outline",
  "secondary",
  "ghost",
  "destructive",
  "link",
] as const;

export const BUTTON_SIZES = ["xs", "sm", "default", "lg"] as const;

export const ICON_BUTTON_SIZES = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const;
