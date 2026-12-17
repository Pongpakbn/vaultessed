# Scenario test findings (user-role walk-through)

Started 2026-12-17. A new user on an empty local database (local Supabase, `LOCAL_DEV_AUTH` switch, PR #94), walking each page and feature. Notes only: nothing here is fixed yet. Account and transaction details from the test statements are deliberately not recorded.

Severity: A = shows wrong numbers or loses data, B = confusing or slows the user down, C = polish.

## Round 1: first run, statement import (3 PDFs, 219 rows)

What held: totals agree across the list, incomes and reports pages; 0 balance mismatches in the PDF check; the second file matched its account by itself; the dashboard warns when bank data is 46 days old.

| # | Sev | Finding | Expected |
|---|-----|---------|----------|
| 1 | A | The import asks "which account is this statement?" (`statement-account-dialog.tsx`) and does offer "put the number on an account you already have", but the dialog opens on "create a new account" by default, and the account form lets last-4 stay empty. A new user with one bank account and no digits on it ends up with a second account and an empty duplicate. (Correction: an earlier note here said the app never asked.) | Default to "use my existing SCB account" when a same-bank account without digits exists; require last-4 for bank and card accounts; never offer "create" when bank + last-4 already match. |
| 2 | A | Account balance shows 0 and the dashboard shows "—" ("set a starting balance") although every statement row carries a running balance. | Derive the opening/closing balance from the statement, or offer it right after import. |
| 3 | A | All 198 imported expenses land in category "Other"; reports by category are empty of meaning. | Suggest categories from merchant text on import, and offer "create a rule" for repeated merchants. |
| 4 | A | PDF page-footer text ("this document is auto-generated ...") is glued into some transaction descriptions. | Drop footer/header lines in the parser (`src/lib/statements/`). |
| 5 | B | Right after import, /expenses and /reports open on the current month (empty) and say "no expenses yet". | Open on the latest month that has data, or say where the data is. |
| 6 | B | Descriptions are the bank's raw string (`X2 ENET DESC : ...`), truncated in the table. | Show a short merchant name; keep the raw text in the detail. |
| 7 | B | Importing needs an account first (extra trip to /wallet), although the dialog in #1 can create one from the file; the "I checked dates, amounts and in/out against the PDF" box is a click-through. | Let the first import create the account from the file; make the check box show what was checked. |
| 8 | C | Account chip on the import page reads "••7426 ••7426" (doubled); the page scrolls on its own when ticking rows. | Show once; keep scroll position. |
| 9 | C | Test-data only: the test user's Thai display name was saved as "???" (my shell encoding), not an app bug. | n/a |

## Round 2: remaining pages (desktop width, light theme)

Worked end to end: set starting balance (validation message shown when empty), record a transfer (the destination list excludes the source), add a recurring bill (monthly summary and next due date computed), add a budget then a cash expense (budget moved from 0 to 120 of 3,000, 4%), add a savings goal (monthly amount computed), calendar shows the day's spend, settings pages load, empty states on every page are clear.

| # | Sev | Page | Finding | Expected |
|---|-----|------|---------|----------|
| 10 | A | Starting-balance dialog | The as-of date field is pre-filled with today. Typing a date appends to it ("17/12/256931/08/2569") and the app accepted that garbled text and saved it as today, silently. | Select-all on focus or replace the value; reject text that is not a single valid date. |
| 11 | B | Starting-balance dialog | The default as-of date is today, but statements end earlier. Every entry dated today is then "not counted" (the page says so after the transfer), which reads as a bug to a new user. | Default to the latest statement date, or the date of the newest imported row. |
| 12 | B | Wallet | The account created by the import is typed "debit card" on the card view but "bank account" in the manage view; the card art is a character illustration even for a bank account. | One type, set from the statement (bank account). |
| 13 | B | Settings > finance vs wallet | Balances are entered in two places (account starting balance, and "current balance" for safe-to-spend), both by hand, though the statement has the balance. | One source: take it from the statement or the account balances. |
| 14 | B | Budgets, reports, expenses | All open on the current month, which is empty after an import of older months. | Same as #5: open on the latest month with data. |
| 15 | B | Goals | A deadline exactly 12 months away shows "13 months" for the monthly amount. | Count whole months to the deadline (or say the current month is included). |
| 16 | C | Cash expense dialog | A "please check the data" alert shows up the moment the category list is opened. | Validate on submit, not when opening the list. |
| 17 | C | Calendar | The bill marker sits on 1 Dec, a date before the bill existed. | Mark only dates on or after the bill's first due date. |
| 18 | C | Settings | The bill and wallet empty states have two identical add buttons each (header and body). | Fine on empty pages; keep one when a list exists. |

## Round 3: edit, delete, categorise, accounts, phone, dark

Worked: editing a cash expense (the total moved by exactly the change) and deleting it behind a confirm dialog (total back to the original); bulk categorising 13 search results with "remember this" (a confirm step explains what will change, and the rule shows under "my category rules"); deleting an account that has a transfer hides it with a clear message and keeps history; installment-plan dialog opens with its Shopee helper; dark theme looks correct on the card page; phone layout has a bottom bar with a "+" button.

| # | Sev | Page | Finding | Expected |
|---|-----|------|---------|----------|
| 19 | B | Category rules | The rule is keyed on the bank's whole raw string ("x2 enet desc : ... note : -"), so a different suffix or channel prefix will not match. | Key rules on the merchant part, or let the user pick the matching text. |
| 20 | B | Phone, expenses | Three action buttons stack above the list, then tabs (scrolling sideways), the filter row and three collapsible bars: the first row sits about 400px down on an 812px screen, and the raw description is cut at ~25 characters. | Move export and import into a menu; show the list first. |
| 21 | B | Wallet | Hiding the account that was "main" leaves no main account ("no main account yet"); the imported account is not made main. | Promote the remaining account, or ask. |
| 22 | C | Wallet | A cash account is created silently by the first cash expense; the dashboard then says "set the starting balance for 2 more accounts". | Say so when it is created, or do not count a zero cash account. |
| 23 | C | Bills > installment dialog | The account list shows "SCB ••7426 ••7426" doubled (same as #8). The dialog is long (50+ controls). | Fix the label; group advanced fields. |
| 24 | C | Balance review | Settings says "1 item needs a cut-off check" but /balance-review says "no actual balance set", two different balance ideas (see #13). | One flow. |

## Not tested

Importing the same file twice and the "may be duplicate" tab (needs the PDF password typed by the owner); refunds; CSV export (a file download, not done without the owner's go-ahead); a real phone and a real screen reader.

## Fix plan (proposal, nothing built yet)

Four pull requests, in this order. Each one is small enough to review alone, adds tests for what it changes, and ends with a re-run of the same scenario (empty database, three statements) to check the numbers.

### PR 1: statement import gets the right account and clean rows (findings 1, 4, 6, 7, 8, 23)
- `statement-account-dialog.tsx`: open on "use my existing account" when a same-bank account without digits exists; hide "create" when bank + last-4 already match an account (`accountsMatchingStatement` in `src/lib/account-kinds.ts`).
- Account form (`account-dialog.tsx`) and the API schema (`src/domain/schemas/accounts.ts`): last-4 required for bank and credit-card accounts, optional for cash and other. Existing accounts without digits are asked on the next import (the attach path already saves them).
- `src/lib/statements/scb.ts`: stop gluing page-footer lines onto the last row of a page (`isContinuationLine`); add a test with the real footer wording.
- Merchant name: derive a short display name at import ("X2 ENET DESC : จ่ายบิล ..." to the merchant part), keep the raw text in the row detail; a test per prefix seen in the three files.
- Fix the doubled "••7426 ••7426" label (one helper, used in the import page, the installment dialog and the wallet).

### PR 2: figures follow the pay cycle, not a carried balance (findings 2, 10, 11, 12, 13, 22, 24)
Owner's direction (2026-12-17): each pay cycle (for example the 25th to the 24th) stands on its own, with no balance or leftover carried over from earlier cycles. The cycle setting already exists (settings > finance, "pay cycle"); what changes is that no page needs a starting balance to show its numbers.
- Per-cycle figures (income, expenses, net) are the primary numbers on the dashboard, reports and account pages. "Total money in accounts" and "available now" become optional extras that only appear once a balance is entered, instead of showing "set a starting balance" on an empty page (finding 2).
- The starting-balance dialog stays for people who want a running balance: default date = latest statement date, select-all on focus, reject text that is not one valid date (findings 10, 11).
- One place for "current balance" if kept (13); /balance-review explains in one sentence when it has nothing to show (24).
- An account made from a statement is a bank account in every view (12); the silent cash account (22) is announced once and not counted as "needs a starting balance".
- Leftover per cycle (owner, 2026-12-17): "income minus expenses of this cycle" is shown as a separate figure and is never added to the next cycle. Dashboard: a "left this cycle" figure for the current cycle. Reports: a list of past cycles, each with its own leftover, no running total. "Money in accounts" and "available now" appear only when a balance has been entered.

### PR 3: pages open where the data is (findings 5, 14, 20)
- /expenses, /incomes, /reports, /budgets: when the current month is empty and an older month has data, open on the latest month with data and say so in a line.
- Phone, expenses: one "more" menu for export and import, list first, filters collapsed, longer visible description (builds on PR 1's short name).

### PR 4: rules and polish (findings 3, 15, 16, 17, 18, 19, 21)
- Category suggestion on import: a small built-in keyword table (food, transport, shopping, bills) shown as suggestions the owner accepts, plus the owner's own saved rules. No network, no AI. Rules key on the merchant part (finding 19).
- Goals: count whole months to the deadline; cash dialog: validate on submit; calendar: no bill marker before the bill existed; when the main account is hidden, promote another or ask.

### PR 5 (later, additive): real balance as a separate view
Owner (2026-12-17): statements feed the per-cycle figures only. The balance that matches the real bank account is a separate, added display (its own block on the overview or on the accounts page), fed by an entered balance or, if the owner wants it later, the last running balance in a statement. It never changes the per-cycle figures. Not part of PR 1 to 4.

### Decisions needed from the owner
1. Decided: last-4 required for bank and card accounts, optional for cash and other.
2. Decided: no carried balance; each pay cycle stands alone (see PR 2). Leftover is per cycle, shown on the dashboard (current cycle) and in reports (each past cycle), never carried over.
3. Decided: category suggestions from a built-in keyword table, editable afterwards.
4. Order: PR 1 and 2 first (wrong numbers), 3 and 4 after?

### Not covered by this plan
Importing the same file twice and the "may be duplicate" tab, refunds, CSV export (a download), and a real phone: test after PR 1 to 3 land.
