"use client";

import { hasAtMostTwoDecimals } from "@/lib/money";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/shared/date-picker";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { getBillPaymentCandidates, recordBillPayment } from "@/lib/data/recurring-bills";
import { formatCurrency, formatDate } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { getDemoLedger, setDemoExpenses } from "@/lib/demo-ledger";
import { withDemoAccount } from "@/lib/demo-accounts";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { findExpenseDuplicates } from "@/lib/data/expense-duplicates";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { AccountSelect } from "@/components/shared/account-select";
import { LockedLink } from "@/components/layout/navigation-lock";
import { useEntryAccounts } from "@/hooks/use-accounts";
import type { Expense, RecurringBill } from "@/types/finance";
import { defaultBillPaymentKind, findBillPaymentMatch, type BillPaymentKind } from "@/lib/bill-payment-kind";
import { plural } from "@/lib/plural";
import { storedLabel } from "@/lib/stored-labels";

/** Connecting a recorded expense never changes its statement-origin data. */
/** Shown when the list of expenses fails to load; the only error with a Reload button. */
const LOAD_ERROR = "Could not load your expenses. Please try again";

export function BillPaymentDialog({ bill, dueDate, demo, onClose, onSaved }: {
  bill: Pick<RecurringBill, "id" | "name" | "amount"> & { category?: string; accountId?: string | null; cardAccountId?: string | null }; dueDate: string; demo: boolean;
  onClose: () => void; onSaved: (paidAmount: number) => void;
}) {
  // A card bill is paid by a transfer into the card, never by a new expense.
  const isCardBill = !!bill.cardAccountId;
  /** What the user picked; null while the dialog still decides by itself. */
  const [chosenKind, setChosenKind] = useState<BillPaymentKind | null>(null);
  const [amount, setAmount] = useState(String(bill.amount));
  const [initialPaidOn] = useState(() => toBangkokISODate(new Date()));
  const [paidOn, setPaidOn] = useState(initialPaidOn);
  const [expenseId, setExpenseId] = useState("");
  /** Null until the list has loaded, so a failed load is not mistaken for "nothing recorded". */
  const [candidates, setCandidates] = useState<Expense[] | null>(null);
  const defaultKind = defaultBillPaymentKind(bill, dueDate, candidates);
  const kind = chosenKind ?? defaultKind;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState("");
  const [suggestedId, setSuggestedId] = useState("");
  const confirmation = useConfirmedAction();
  const { accounts, defaultId } = useEntryAccounts();
  const [accountChoice, setAccountChoice] = useState("");
  const accountId = accountChoice === "none" ? "" : accountChoice || (accounts.some(a => a.id === bill.accountId) ? bill.accountId! : defaultId);
  const dirty = kind !== defaultKind || amount !== String(bill.amount) || paidOn !== initialPaidOn || expenseId !== suggestedId || search !== "" || accountChoice !== "";
  function requestClose() {
    if (busyRef.current || confirmation.busy) return;
    if (dirty) {
      confirmation.request({ title: "Discard unsaved changes?", description: "What you entered in this form will not be saved", confirmLabel: "Discard", destructive: true, action: onClose });
    } else onClose();
  }
  useEffect(() => {
    let active = true;
    const load = demo ? Promise.resolve(isCardBill ? [] : getDemoLedger().expenses.filter(e => e.status === "confirmed" && e.analysis?.kind !== "transfer")) : getBillPaymentCandidates(bill.id, dueDate, { accountId: bill.accountId, cardAccountId: bill.cardAccountId });
    load.then(rows => {
      if (!active) return;
      setCandidates(rows); setLoading(false); setError("");
      const match = findBillPaymentMatch(rows, { amount: bill.amount }, dueDate);
      if (match) { setExpenseId(id => id || match.id); setSuggestedId(match.id); }
    }).catch(() => { if (active) { setLoading(false); setError(LOAD_ERROR); } });
    return () => { active = false; };
  }, [demo, isCardBill, bill.id, bill.amount, bill.accountId, bill.cardAccountId, dueDate, retry]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busyRef.current) return;
    if (kind === "existing" && !expenseId) { setError("Choose a recorded expense"); return; }
    const value = Number(amount);
    if (kind === "new" && (!amount.trim() || !Number.isFinite(value) || value <= 0 || value > 10_000_000 || !hasAtMostTwoDecimals(value) || !paidOn || paidOn > toBangkokISODate(new Date()))) { setError("Enter the amount paid, above 0 and up to 10,000,000 baht with up to 2 decimal places, and a date no later than today"); return; }
    busyRef.current = true; setBusy(true); setError("");
    const persist = async () => {
      busyRef.current = true; setBusy(true); setError("");
      try {
        if (!demo) await recordBillPayment(bill.id, dueDate, kind === "existing" ? { kind: "existing", expenseId } : { kind: "new", amount: value, paidOn, accountId: accountId || null });
        else if (kind === "new") {
          setDemoExpenses(prev => [{
            ...withDemoAccount({
              amount: value,
              expenseDate: paidOn,
              category: bill.category ?? "สาธารณูปโภค",
              merchantName: bill.name,
              paymentMethod: null,
              source: "web" as const,
              status: "confirmed" as const,
              note: null,
              accountId: accountId || null,
            }),
            id: `exp-bill-${crypto.randomUUID().slice(0, 8)}`,
            userId: MOCK_USER_ID,
            createdAt: new Date().toISOString(),
          }, ...prev]);
        }
        onSaved(kind === "new" ? value : candidates?.find(e => e.id === expenseId)?.amount ?? bill.amount); onClose();
      } finally { busyRef.current = false; setBusy(false); }
    };
    try {
      const matches = kind === "new" && !demo ? await findExpenseDuplicates({ amount: value, expenseDate: paidOn }) : [];
      if (matches.length) confirmation.request({ title: "Possible duplicate expense", description: `${formatCurrency(value)} on ${formatDate(paidOn)} matches ${plural(matches.length, "entry", "entries")}:\n${matches.slice(0, 5).map(row => row.merchantName || storedLabel(row.category)).join("\n")}\nGo back and link the existing expense, or create a new one if this is a separate payment`, confirmLabel: "It is separate, create new", action: persist });
      else await persist();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save"); }
    finally { busyRef.current = false; setBusy(false); }
  }
  // Expenses from the bill's own account come first; the others stay in the list.
  const fromBillAccount = (e: Expense) => (bill.accountId && e.analysis?.accountId === bill.accountId ? 0 : 1);
  const items = [...candidates ?? []].sort((a, b) => fromBillAccount(a) - fromBillAccount(b) || Math.abs(a.amount - bill.amount) - Math.abs(b.amount - bill.amount) || Math.abs(Date.parse(a.expenseDate) - Date.parse(dueDate)) - Math.abs(Date.parse(b.expenseDate) - Date.parse(dueDate)))
    .filter(e => e.id === expenseId || `${e.merchantName ?? ""} ${e.note ?? ""} ${e.amount}`.toLowerCase().includes(search.trim().toLowerCase()))
    .map(e => ({ value: e.id, label: `${formatDate(e.expenseDate)} · ${e.merchantName ?? "Not specified"} · ${formatCurrency(e.amount)}` }));
  return <><Dialog open onOpenChange={open => { if (!open) requestClose(); }}><DialogContent className="sm:max-w-lg">
    <DialogHeader><DialogTitle>Mark as paid</DialogTitle><DialogDescription>{bill.name} · due {formatDate(dueDate)} · expected amount {formatCurrency(bill.amount)}{demo ? " · Demo mode, nothing is really saved" : ""}</DialogDescription></DialogHeader>
    <DialogForm onSubmit={submit} disabled={busy} footer={<DialogFooter><Button type="button" variant="ghost" disabled={busy} onClick={requestClose}>Cancel</Button><Button type="submit" disabled={busy || (kind === "existing" && (loading || !expenseId))}>{busy ? "Saving…" : "Mark as paid"}</Button></DialogFooter>}>
      {isCardBill ? <p className="text-sm text-text-secondary">This bill is a credit card payment. Paying a card is a transfer to the card, not a new expense. Choose the transfer you already recorded. If there is none yet, <LockedLink className="text-text-brand underline" href="/wallet?view=manage">record a transfer on the accounts page</LockedLink> or import a statement and match the transfer first</p>
        : <div className="space-y-2"><p className="text-sm font-medium" aria-hidden="true">How to record it</p><SegmentedControl<BillPaymentKind> label="How to record it" fullWidth value={kind} onChange={setChosenKind} options={[["existing", "Already recorded"], ["new", "New expense"]]} /></div>}
      {kind === "existing" || isCardBill ? <>
        <Field label="Search recorded expenses" id="bill-pay-search"><Input value={search} disabled={loading} onChange={event => setSearch(event.target.value)} placeholder="Merchant, details or amount" /></Field>
        <Field label="Recorded expense" id="bill-pay-expense" hint={<>{expenseId && expenseId === suggestedId ? "Picked for you: same amount as the bill, close to the due date · " : ""}{isCardBill ? "Only transfers to this card are shown" : bill.accountId ? "Entries from the bill’s account come first, then the closest amounts" : "Closest amounts first"} · Only confirmed entries not linked to a bill, within 31 days before or after the due date</>}>
          <Select value={expenseId || null} disabled={loading || !items.length} items={items} onValueChange={v => setExpenseId(String(v))}><SelectTrigger id="bill-pay-expense" className="w-full"><SelectValue placeholder={loading ? "Loading…" : "Choose expense"} /></SelectTrigger><SelectContent>{items.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent></Select>
        </Field>
        {!loading && !items.length ? <p className="text-sm text-text-secondary">{isCardBill ? "No transfers to this card to link yet" : "No expenses to choose from. If it is not recorded yet, choose “New expense”"}</p> : null}
      </> : <>
        <p className="text-sm text-text-secondary">{chosenKind === null ? `No recorded expense of ${formatCurrency(bill.amount)} was found close to the due date, so a new one will be added. If you recorded it with another amount, choose “Already recorded”` : "A new expense will be added. Check that it was not already recorded from a slip or statement"}</p>
        <Field label="Amount paid" id="bill-pay-amount"><AmountInput value={amount} onValueChange={({ value }) => setAmount(value)} /></Field>
        <Field label="Date paid" id="bill-pay-date"><DatePicker id="bill-pay-date" value={paidOn} onChange={setPaidOn} /></Field>
        <AccountSelect id="bill-pay-account" controlClassName="w-full" accounts={accounts} value={accountId} onChange={id => setAccountChoice(id || "none")} />
      </>}
      {error ? <Alert tone="danger" title={error} action={error === LOAD_ERROR ? <Button type="button" variant="outline" onClick={() => { setLoading(true); setRetry(n => n + 1); }}>Reload</Button> : undefined} /> : null}
      {kind === "existing" && !loading && items.length > 0 && !expenseId ? <p className="text-xs text-text-secondary">Choose an expense first, then you can save</p> : null}
    </DialogForm>
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}
