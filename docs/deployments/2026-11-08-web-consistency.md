# Web consistency and production preparation — 8 November 2026

The web recording, planning and transaction detail changes are prepared for the existing Vercel project `maxpongpak/vaultessed` and production branch `master`.

Cross-page fixes:

- Demo budgets now share the same in-memory ledger as expenses and incomes, including edits and monthly budget copies. Reports and planning use the current ledger rather than the original seeds.
- Expense, income, budget and planning readers reload when a quick-entry write finishes after navigating away, and ignore obsolete responses.
- Budget refresh shows loading until current data arrives instead of retaining a ready label over old totals.
- Added regression coverage for expense creation, amount/category/date changes, pending/cancelled states and retained budgets across months.

Validation before deployment: typecheck, full ESLint, production build; 730 tests passed and 85 skipped.

Production database: the user explicitly approved migrations 035 and 036. Applied both to `pbgsukwzcnahgayedylw` through its SQL Editor. All 15 read-only verification checks passed, including RLS, guarded RPCs, blocked direct writes and anonymous access. Existing expense/income counts remained 106/17 before and after schema changes. Migration history was not repaired; do not run a blind `db push` against this project.

Local browser check: added a confirmed food expense of 125.50, edited it to 175.25, and verified Today at 175.25, a 200.00 food budget with 175.25 spent / 24.75 remaining, and planning risk at 88%. This was labelled demo data, not a production write.

Production deployment and the live expense flow will be verified after pushing this version.
