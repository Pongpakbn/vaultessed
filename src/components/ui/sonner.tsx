"use client";

import { Toaster as WdsToaster } from "@pongpakbn/ui";

/**
 * The design system's toast container (Radix Toast: pauses on hover and
 * focus, F8 jumps to it, swipe to dismiss). Mounted once in the root layout,
 * under WdsProvider so its labels follow the UI language. Toasts are raised
 * through `notify` in src/lib/notify.ts.
 */
function Toaster() {
  // The wrapper scopes the position and size overrides in globals.css; the viewport inside is position: fixed.
  return <div data-slot="app-toaster"><WdsToaster /></div>;
}

export { Toaster };
