# หลายบัญชี

Primary surfaces: `/`, `/accounts`, `/accounts/transfers-review`, `/expenses`, `/incomes`, `/reports`, `/bills`, `/settings/finance`, `/statements`.
Spec: `docs/multi-account.md`, `docs/multi-account-spec.md`. Demo mode has 4 accounts (bank, bank, cash, credit card), so most of this can be driven without a database.

| Check | How |
|---|---|
| Account tabs | `/` shows tabs "ทุกบัญชี" + each account; pick one, month income/expense and today's list change, reload keeps the tab; picking the card shows "ยอดค้างบัตร" |
| Default account | `/accounts` badge "บัญชีหลัก"; quick entry starts on it; the home tab wins when one is chosen |
| Account on every entry | quick entry, expense/income forms and the bill payment dialog have a บัญชี field |
| Bulk account | `/expenses` select rows, panel sets or clears the account; transfer legs abort the batch |
| Account filter | `/expenses?account=<id>`, `?account=none`; Back restores it; `/reports?account=<id>` changes figures and cash flow, budget stays all accounts |
| Transfers | `/accounts/transfers-review` lists guesses, link and dismiss; import page links to it with a count |
| Balance source | `/settings/finance` switch to accounts shows both totals first; no total when an account lacks an opening balance |
| Credit card | account dialog cycle days; home bills card shows "ยอดบัตร"; a card bill refuses a new expense and links only transfers into that card |
| Bills and installments | bill form pay-from account and "บิลนี้คือค่าบัตรเครดิต"; installment form account |
| Statements | an SCB file still reads; a non-SCB file says the bank is not supported |

## /wallet และบัญชีที่เลือก
1. เปิด /wallet เห็นบัตรทุกบัญชีและบัตร "ทุกบัญชี"
2. กดบัตรหนึ่งใบ แล้วเปิดรายจ่าย/รายรับ/รายงาน/บิล: เห็นแถบ "กำลังดู ..." และข้อมูลกรองตามบัตร
3. งบประมาณและเป้าหมายแสดงแถบบอกว่าเป็นยอดรวมทุกบัญชี
4. กด "ดูทุกบัญชี" แถบหาย ข้อมูลกลับเป็นรวม
