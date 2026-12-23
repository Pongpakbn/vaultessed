---
name: verify
description: Drive the finance-dashboard web app like a user and prove it works — sign-in, dashboard data, expense creation, charts. Use when asked to verify, smoke-test, or prove a change works in the real app.
---

# Verify the finance dashboard

The app: Next.js 16 + Supabase, English-only personal finance UI; categories, payment methods and income types
are stored in Thai and translated for display by `src/lib/stored-labels.ts`.
Surface: the web UI, on this machine or deployed.

## Launch

```bash
# One-time per checkout (playwright-core is intentionally not a
# package.json dependency):
npm i --no-save playwright-core

# The whole app with throwaway data, signed in. Stays in the foreground; run it in the background.
node .claude/skills/verify/helpers/local-stack.mjs      # http://localhost:4100
```

`local-stack.mjs` runs `next dev` on an in-memory Postgres (PGlite) with every migration in `supabase/migrations`, plus a
stand-in for the sign-in service. It needs no Docker and blanks every hosted key, so nothing can reach the production
database. Stop it and the data is gone. Only one `next dev` can run per checkout: stop another one first.

Ready when it prints "Ready"; the first compile of a route can take ~10s, which every wait below allows for.

`npm run dev` alone is not enough for the drives: without sign-in configured it shows sample data, and they say so and stop.

## Drive

One command drives the primary user path (signed in → dashboard renders real data → reports charts → create an expense → it appears):

```bash
VERIFY_BASE_URL=http://localhost:4100 node .claude/skills/verify/helpers/drive.mjs
```

Every helper takes the address from its first http argument, else `VERIFY_BASE_URL`, else `http://localhost:4000`.

Exit 0 = every assertion held, 1 = a step failed or timed out, or the cleanup did. It prints one line per assertion and
writes screenshots to `evidence/` next to this file (`evidence/failure-*.png` on a failure).

What it asserts (the user path, not internals):
1. Signed out, `/` redirects to `/auth/login` (skipped on the local stack, where everyone is signed in). Signed in, the app hands out a session.
2. The dashboard's "Income this cycle" card holds an amount, not a skeleton.
3. `/reports` (sidebar link "Reports") shows the "Net" card and at
   least two recharts SVGs (`svg.recharts-surface`).
4. Creating an expense via the real form (sidebar link "Transactions", button
   "Add cash entry", fields `#expense-amount`, `#expense-merchant`, category
   via the Select trigger `#expense-category`, which starts empty) shows
   the success toast and the new row "verify drive" in `/expenses`. The row is deleted afterwards through the app's API.
5. Zero console errors (React DevTools notice excluded).

## Drive a deployed app

This signs in to the real Workspace as `verify.bot` and writes to the production database (its own rows, removed again).
Ask the user first.

```bash
node .claude/skills/verify/helpers/ensure-user.mjs     # creates or repairs the account and its seed data; also writes
node .claude/skills/verify/helpers/drive.mjs https://vaultessed.vercel.app
```

Both read `VERIFY_PASSWORD` from `.env.local` (variables already set win) and never print it. `session.mjs` types it only on the
Workspace host over https.

Mechanics: spawns its own headless Edge (`--headless=new`,
`--remote-debugging-port=9333`, throwaway profile dir), drives it
over CDP with playwright-core. It never touches an existing browser.

## Evidence

Screenshots land in `.claude/skills/verify/evidence/` (gitignored)
and survive cleanup. A proof = the exit-0 run output PLUS the
screenshots PLUS the console-error count.

## Cleanup

`drive.mjs` always closes its page and kills the Edge process it
spawned, then deletes the throwaway profile dir — including on
failure. It does not kill the dev server (it did not start it) and
never deletes `evidence/`.

## Helpers

- `session.mjs` — shared by all of them: `BASE`, `signIn(page)`, `api(page, method, path, body)` (the app's API as the signed-in user).
- `local-stack.mjs`, `ensure-user.mjs`, `drive.mjs` — above.
- `drive-pages.mjs` — every page loads under the CSP, by address and by sidebar link; prints timings.
- `drive-toasts.mjs` — action results as toasts (add, delete, a failed delete over its dialog) at 1440/375 in light and dark:
  top right (full width at the top on phones), overlay surface, hairline edge, close button, reduced motion, CSP.
- `drive-expenses-month.mjs` — month filter, paging, form limits.
- `drive-bill-pay.mjs`, `drive-bill-schedules.mjs` — paying a bill; weekly and yearly bills and the payment history.
- `drive-income-day.mjs [--save]` — payday settings; `--save` stores them and puts the old ones back.
- `drive-settings.mjs` — every settings category at 1440/375 and the theme switch.
- `drive-profile-fallback.mjs` — the name in the sidebar when the profile request fails.
- `drive-a11y.mjs` — skip link, contrast, focus, field errors, tap areas. Fails today on real gaps in the app: the skip link comes
  after the sidebar, and several controls on `/bills` answer taps on less than 44px.
- `drive-account.mjs`, `drive-pending.mjs` — for pages this app no longer has; they do not run.

Action results (saved, deleted, server errors) are toasts from
`@pongpakbn/ui`, not banners in the page: wait for
`li[data-tone]:has-text('…')` (`data-tone` is success/info/danger).
Field errors under inputs and load failures stay inline. Set
`VERIFY_EVIDENCE_DIR` outside the repo when the dev server runs from
a worktree, or the screenshots trigger rebuilds.

Feature map: `features/README.md` — every user-facing feature and how
to drive it. A proof that drives one entry point is incomplete when
the map lists others.
