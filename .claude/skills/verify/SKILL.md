---
name: verify
description: Drive the finance-dashboard web app (Next.js, localhost:4000) like a user and prove it works — login, dashboard data, expense creation, charts. Use when asked to verify, smoke-test, or prove a change works in the real app.
---

# Verify the finance dashboard

The app: Next.js 16 + Supabase, English-only personal finance UI; categories, payment methods and income types
are stored in Thai and translated for display by `src/lib/stored-labels.ts`.
Surface: the web UI at `http://localhost:4000` (dev).

## Launch

```bash
# One-time per checkout (playwright-core is intentionally not a
# package.json dependency):
npm i --no-save playwright-core

# Start the dev server only if it is not already up:
curl -s -o /dev/null -w "%{http_code}" http://localhost:4000/login
# → 200 means it is up; anything else:
npm run dev &   # port 4000, needs .env.local for real-data mode
```

Readiness = `curl http://localhost:4000/login` answers 200. First
compile of a route can take ~10s; every wait below already allows for
that. Teardown: the drive helper kills the Edge instance it spawned;
leave a dev server you did not start alone.

## Doctor

Run before driving whenever anything looks off (all read-only):

```bash
node .claude/skills/verify/helpers/ensure-user.mjs
```

Exits 0 and prints `{"username":...,"email":...,"password":...,"userId":...}` when
the Supabase project answers, the verify account exists with the
password in `VERIFY_PASSWORD` (`.env.local`, any long random value), and the account has seed data for the current month.
It also CREATES or repairs all of that idempotently — stale test
credentials are how this skill was born; it never depends on
hand-set passwords.

## Drive

One command drives the primary user path (login → dashboard renders
real data → reports charts present → create an expense → it appears):

```bash
node .claude/skills/verify/helpers/drive.mjs
```

Exit 0 = every assertion held. It prints one line per assertion and
writes screenshots to `evidence/` next to this file. Failures print
the failing step and leave `evidence/failure-*.png`.

What it asserts (the user path, not internals):
1. `/login` accepts the verify account and lands on `/`.
2. The dashboard's month cards ("Income this month" …) hold real amounts
   (seed data), not skeletons.
3. `/reports` (sidebar link "Reports") shows the "Net" card and at
   least two recharts SVGs (`svg.recharts-surface`).
4. Creating an expense via the real form (sidebar link "Transactions", button
   "Add expense", fields `#expense-amount`, `#expense-merchant`, category
   via the Select trigger `#expense-category`, which starts empty) shows
   the success toast and the new row "verify drive" in `/expenses`.
5. Zero console errors (React DevTools notice excluded).

Mechanics: spawns its own headless Edge (`--headless=new`,
`--remote-debugging-port=9333`, throwaway profile dir), drives it
over CDP with playwright-core. It never touches an existing browser.

## Evidence

Screenshots land in `.claude/skills/verify/evidence/` (gitignored)
and survive cleanup. A proof = the exit-0 run output PLUS the
screenshots PLUS the console-error count. Side effects worth
checking alongside: the created expense row is real — query it with
the service key if in doubt:

```bash
node -e "..." # see features/expense-tracking.md for the exact probe
```

## Cleanup

`drive.mjs` always closes its page and kills the Edge process it
spawned, then deletes the throwaway profile dir — including on
failure. It does not kill the dev server (it did not start it) and
never deletes `evidence/`.

## Helpers

- `helpers/ensure-user.mjs` — idempotent verify account + seed.
  Run: `node .claude/skills/verify/helpers/ensure-user.mjs`
- `helpers/drive.mjs` — the drive above.
  Run: `node .claude/skills/verify/helpers/drive.mjs`
- `helpers/drive-toasts.mjs` — action results as toasts (wrong login,
  expense add/delete, a failed delete over its dialog, profile save) at
  1440/375 in light and dark: top right (full width at the top on phones),
  overlay surface, tone stripe, English close button, reduced motion, CSP.
  Works against production too: pass `https://vaultessed.vercel.app`.
  Run: `node .claude/skills/verify/helpers/drive-toasts.mjs [baseUrl]`

Action results (saved, deleted, server errors) are toasts from
`@pongpakbn/ui`, not banners in the page: wait for
`li[data-tone]:has-text('…')` (`data-tone` is success/info/danger).
Field errors under inputs and load failures stay inline. Set
`VERIFY_EVIDENCE_DIR` outside the repo when the dev server runs from
a worktree, or the screenshots trigger rebuilds.

Feature map: `features/README.md` — every user-facing feature and how
to drive it. A proof that drives one entry point is incomplete when
the map lists others.
