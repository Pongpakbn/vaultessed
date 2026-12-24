"use client";

import { demoInstallmentPlans } from "@/lib/mock-data";
import { addDaysISO } from "@/lib/finance-calc";
import { CalendarClockIcon, PlusIcon } from "@pongpakbn/icons";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { Alert, AmountInput, Checkbox, Disclosure, Field, Radio, RadioGroup } from "@pongpakbn/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { ListErrorCard, ListLoadingCard } from "@/components/shared/list-page";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/shared/date-picker";
import { FieldSelect } from "@/components/shared/field-select";
import { plansForAccount } from "@/lib/wallet";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { accountOptionLabel } from "@/lib/account-kinds";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { getInstallments, linkInstallmentPayment, reconcileInstallmentPayment, saveInstallmentPlan, unlinkInstallmentPayment } from "@/lib/data/installments";
import { getExpensesBetween } from "@/lib/data/expenses";
import { calculateInstallments, installmentDates, unlinkPayment, unpaidInstallments, validateInstallmentTerms, type InstallmentCalculation, type InstallmentPlan, type InstallmentState, type InstallmentTerm } from "@/lib/installments";
import { financeKeys } from "@/lib/finance-queries";
import { formatCurrency, formatDate, formatCategory } from "@/lib/format";
import { toBangkokISODate } from "@/lib/finance-calc";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import { getDemoLedger } from "@/lib/demo-ledger";
import { notify } from "@/lib/notify";
import type { Expense } from "@/types/finance";
import { plural } from "@/lib/plural";

/** `accountId`: only the plans paid with that account (the chosen card); null shows every plan. */
export function InstallmentPlansContent({ demo, accountId = null }: { demo: boolean; accountId?: string | null }) {
  const [demoState, setState] = useState<InstallmentState | null>(() => demo ? { plans: demoInstallmentPlans(), payments: [] } : null);
  const live = useQuery({ queryKey: financeKeys.installments, queryFn: getInstallments, enabled: !demo });
  const [savedButNotReloaded, setSavedButNotReloaded] = useState(false);
  const failed = !demo && live.isError && !live.isFetching;
  const error = !failed ? "" : savedButNotReloaded ? "Saved, but the latest entries could not be loaded. Reload before making more changes" : live.error instanceof Error ? live.error.message : "Could not load installments";
  // After a failed load the old plans are not shown: editing an outdated plan could overwrite a newer one.
  const state = demo ? demoState : live.isError ? null : live.data ?? null;
  const [editing, setEditing] = useState<InstallmentPlan | "new" | null>(null);
  const [paying, setPaying] = useState<{ plan: InstallmentPlan; term: InstallmentTerm } | null>(null);
  const confirmation = useConfirmedAction();
  async function refreshAfterWrite() {
    // The save already started a refresh; join it.
    const result = await live.refetch({ cancelRefetch: false });
    setSavedButNotReloaded(result.isError);
  }
  const shownPlans = state ? (accountId ? plansForAccount(state.plans, accountId) : state.plans) : [];
  const dues = state ? unpaidInstallments({ ...state, plans: shownPlans }) : [];
  const unpaidTotal = dues.reduce((sum, term) => sum + Math.round(term.amount * 100), 0) / 100;
  return <section id="installments" className="mt-8 scroll-mt-20 space-y-4" aria-labelledby="installments-title">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="installments-title" className="text-heading-sm">Installment plans</h2><p className="mt-1 text-sm text-text-secondary">For example SPayLater: each payment can differ, there is a last payment, and you can link payments from your statement</p></div><Button variant="outline" disabled={!state || !!error} onClick={() => setEditing("new")}><PlusIcon className="size-4" aria-hidden="true" />Add installment plan</Button></div>
    {error ? <ListErrorCard title="Could not load installment plans" description={error} onRetry={() => { setSavedButNotReloaded(false); void live.refetch(); }} /> : null}
    {!state && !error ? <ListLoadingCard rows={2} /> : null}
    {state ? <>
      {/* Totals and the how-to only once there is a plan; an empty list says it in the empty state instead. */}
      {shownPlans.length > 0 ? <>
        <p className="text-sm">Left to pay on tracked plans <span className="font-medium tabular-nums"><RollingCounter value={unpaidTotal} /></span> · {plural(dues.length, "payment")}</p>
        <p className="text-xs text-text-secondary">Enter the full amount to have the payments worked out, or use the monthly amounts from Shopee. Several orders can share one plan. Setting up a plan does not create an expense</p>
      </> : <Card><CardContent><EmptyState size="sm" icon={<CalendarClockIcon className="size-6" aria-hidden="true" />} title={accountId && state.plans.length ? "No installment plans for this card" : "No installment plans yet"} description={accountId && state.plans.length ? "Plans for other accounts are hidden. Choose “All accounts” in the filter above to see them" : "For example 800 baht for 2 months, then 500 baht for 2 more, and the plan ends. Setting up a plan does not create an expense"} /></CardContent></Card>}
      {shownPlans.map(plan => {
        const payments = new Map(state.payments.filter(payment => payment.planId === plan.id).map(payment => [payment.dueDate, payment]));
        const remaining = plan.terms.filter(term => !payments.has(term.dueDate));
        return <Card key={plan.id}><CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-label-md">{plan.name}</h3><p className="text-xs text-text-secondary">{!plan.isActive ? "Paused · no money set aside" : remaining.length ? `${remaining.length} of ${plural(plan.terms.length, "payment")} left` : "All payments done"} · last payment {formatDate(plan.terms.at(-1)!.dueDate)}</p></div><Button variant="outline" disabled={confirmation.busy || !!error} onClick={() => setEditing(plan)}>Edit amounts/payments</Button></div>
          <ul className="divide-y">{plan.terms.map((term, index) => {
            const payment = payments.get(term.dueDate);
            return <li key={term.dueDate} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm">Payment {index + 1} · {formatDate(term.dueDate)}</p><p className="text-sm font-medium tabular-nums">{formatCurrency(term.amount)} · {payment ? "Payment linked" : term.dueDate < toBangkokISODate(new Date()) ? "Overdue on the plan" : "Payment not linked yet"}</p></div>
              {payment ? <Button variant="ghost" disabled={confirmation.busy || !!error} onClick={() => confirmation.request({ title: "Unlink this payment?", description: "The statement entry stays as it is. This installment goes back to unpaid and money is set aside for it again", confirmLabel: "Unlink", destructive: true, action: async () => { if (demo) setState(current => current ? unlinkPayment(current, payment.id) : current); else { await unlinkInstallmentPayment(payment.id); await refreshAfterWrite(); } } })}>Unlink</Button> : <Button variant="outline" disabled={!plan.isActive || !!error} onClick={() => setPaying({ plan, term })}>Link payment</Button>}
            </li>;
          })}</ul>
        </CardContent></Card>;
      })}
    </> : null}
    {editing ? <InstallmentPlanForm plan={editing === "new" ? null : editing} payments={state?.payments ?? []} onClose={() => setEditing(null)} onSave={async (name, terms, active, accountId) => {
      const id = editing === "new" ? null : editing.id;
      if (demo) {
        if (state?.plans.some(plan => plan.id !== id && plan.name.trim().toLowerCase() === name.trim().toLowerCase())) throw new Error("A plan with this name already exists. Please edit that one");
        const plan = { id: id ?? crypto.randomUUID(), name, terms, isActive: active, accountId };
        setState(current => current ? { ...current, plans: id ? current.plans.map(item => item.id === id ? plan : item) : [...current.plans, plan] } : current);
      } else { await saveInstallmentPlan(id, name, terms, active, accountId); await refreshAfterWrite(); }
      notify.success(demo ? "Plan saved (sample data)" : "Installment plan saved");
    }} /> : null}
    {paying && state ? <InstallmentPaymentDialog plan={paying.plan} term={paying.term} usedIds={state.payments.map(payment => payment.expenseId)} demo={demo} onClose={() => setPaying(null)} onSave={async (expense, adjustAmount) => {
      if (demo) setState(current => current ? { ...current, plans: current.plans.map(plan => plan.id === paying.plan.id && adjustAmount ? { ...plan, terms: plan.terms.map(term => term.dueDate === paying.term.dueDate ? { ...term, amount: expense.amount } : term) } : plan), payments: [...current.payments, { id: crypto.randomUUID(), planId: paying.plan.id, dueDate: paying.term.dueDate, expenseId: expense.id, plannedAmount: paying.term.amount }] } : current);
      else { if (adjustAmount) await reconcileInstallmentPayment(paying.plan.id, paying.term.dueDate, expense.id, paying.term.amount, expense.amount); else await linkInstallmentPayment(paying.plan.id, paying.term.dueDate, expense.id); await refreshAfterWrite(); }
      notify.success("Payment linked · no extra expense created");
    }} /> : null}
    {confirmation.confirmation}
  </section>;
}

function InstallmentPlanForm({ plan, payments, onClose, onSave }: { plan: InstallmentPlan | null; payments: InstallmentState["payments"]; onClose: () => void; onSave: (name: string, terms: InstallmentTerm[], active: boolean, accountId: string | null) => Promise<void> }) {
  const { accounts } = useEntryAccounts();
  const [accountId, setAccountId] = useState(plan?.accountId ?? "");
  const [name, setName] = useState(plan?.name ?? "SPayLater");
  const [firstDate, setFirstDate] = useState(plan?.terms[0].dueDate ?? toBangkokISODate(new Date()));
  const [count, setCount] = useState(String(plan?.terms.length ?? 4));
  const [paymentAmount, setPaymentAmount] = useState("");
  // Only what was typed or filled in for one payment; the rest follow `paymentAmount`. See amountOf.
  const [amounts, setAmounts] = useState<string[]>([]);
  const [calculationMode, setCalculationMode] = useState<InstallmentCalculation["mode"]>("principal");
  const [fullAmount, setFullAmount] = useState("");
  const [annualRate, setAnnualRate] = useState("");
  const [regularPayment, setRegularPayment] = useState("");
  const [active, setActive] = useState(plan?.isActive ?? true);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [error, setError] = useState("");
  const confirmation = useConfirmedAction();
  const draft = JSON.stringify({ name, firstDate, count, paymentAmount, amounts, active, calculationMode, fullAmount, annualRate, regularPayment, accountId });
  const [initialDraft] = useState(draft);
  function close() { if (lock.current) return; if (draft !== initialDraft) confirmation.request({ title: "Discard this plan?", description: "What you entered in this form will not be saved", confirmLabel: "Discard", destructive: true, action: onClose }); else onClose(); }
  let dates: string[] = [];
  try { dates = installmentDates(firstDate, Number(count)); } catch { /* Validation is shown on submit. */ }
  const paidDates = new Set(payments.filter(payment => payment.planId === plan?.id).map(payment => payment.dueDate));
  const paidAmounts = new Map(plan?.terms.filter(term => paidDates.has(term.dueDate)).map(term => [term.dueDate, String(term.amount)]));
  /** A paid installment keeps its amount. Others: their own amount, then the amount per payment, then what the plan had. */
  const amountOf = (date: string, index: number) => paidAmounts.get(date) ?? amounts[index] ?? (paymentAmount || String(plan?.terms[index]?.amount ?? ""));
  let calculation: ReturnType<typeof calculateInstallments> | null = null;
  let calculationError = "";
  if (fullAmount.trim()) {
    try { calculation = calculateInstallments({ amount: Number(fullAmount), count: Number(count), mode: calculationMode, annualRate: annualRate.trim() ? Number(annualRate) : undefined, regularPayment: calculationMode === "repaymentTotal" && Number(count) > 1 && regularPayment.trim() ? Number(regularPayment) : undefined }); }
    catch (error) { calculationError = error instanceof Error ? error.message : "Could not calculate"; }
  }
  const totalCents = dates.reduce((sum, date, index) => sum + Math.round(Number(amountOf(date, index)) * 100), 0);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (lock.current) return; setError("");
    try {
      const terms = dates.map((dueDate, index) => ({ dueDate, amount: Number(amountOf(dueDate, index)) }));
      validateInstallmentTerms(terms);
      if (!name.trim() || name.trim().length > 100) throw new Error("Enter a plan name of up to 100 characters");
      if (plan?.terms.some(term => paidDates.has(term.dueDate) && !terms.some(next => next.dueDate === term.dueDate && next.amount === term.amount))) throw new Error("A paid installment cannot be changed. Unlink its payment first");
      lock.current = true; setBusy(true);
      await onSave(name.trim(), terms, active, accountId || null); onClose();
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save"); }
    finally { lock.current = false; setBusy(false); }
  }
  return <><Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent className="sm:max-w-lg lg:max-w-4xl" showCloseButton={!busy}>
    <DialogHeader><DialogTitle>{plan ? "Edit installment plan" : "Add installment plan"}</DialogTitle><DialogDescription>Enter the amount per payment and the number of payments from your Shopee bill</DialogDescription></DialogHeader>
    <DialogForm onSubmit={submit} disabled={busy} footer={<DialogFooter><Button type="button" variant="ghost" onClick={close}>Cancel</Button><Button type="submit">{busy ? "Saving…" : "Save installment plan"}</Button></DialogFooter>}>
      <div className="grid gap-6 lg:grid-cols-2">
      <section aria-label="Plan details" className="min-w-0 space-y-4">
      <Field label="Plan name" id="installment-name" required><Input value={name} maxLength={100} onChange={event => setName(event.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Amount per payment" id="installment-payment-amount"><AmountInput value={paymentAmount} placeholder="0.00" onValueChange={({ value }) => { setPaymentAmount(value); setAmounts([]); }} /></Field><Field label="Payments to track" id="installment-count" required><Input type="number" inputMode="numeric" min="1" max="120" value={count} onChange={event => setCount(event.target.value)} /></Field></div>
      <p className="text-xs text-text-secondary">The amount fills every unpaid payment in the schedule. If some payments differ, change them there afterwards</p>
      <Field label="First due date" id="installment-first-date"><DatePicker id="installment-first-date" value={firstDate} onChange={setFirstDate} /></Field>
      <p className="text-xs text-text-secondary">Start from the first payment you want to track. Leave out payments made before you used this app. In shorter months the due date moves to the last day of the month</p>
      {dates.length ? <p className="text-sm">Ends {formatDate(dates.at(-1)!)} · {plural(dates.length, "payment")}</p> : null}
      {accounts.length ? <Field label="Account/card used" id="installment-account" hint="Optional. When you link a payment, entries from this account are listed first"><FieldSelect id="installment-account" className="w-full" value={accountId} onValueChange={setAccountId} emptyLabel="Not specified" options={accounts.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} /></Field> : null}
      <Disclosure summary="Calculate from the full amount">
        {paidDates.size ? <p className="text-sm text-text-secondary">This plan has linked payments, so the full amount cannot be changed. You can edit unpaid amounts in the payment schedule</p> : <div className="space-y-3">
          <SegmentedControl<"principal" | "repaymentTotal"> label="Which full amount is this?" fullWidth value={calculationMode} onChange={setCalculationMode} options={[["principal", "Before interest"], ["repaymentTotal", "With interest"]]} />
          <Field label={calculationMode === "principal" ? "Purchase price before interest" : "Total to pay shown by Shopee"} id="installment-full-amount"><AmountInput value={fullAmount} onValueChange={({ value }) => setFullAmount(value)} /></Field>
          {calculationMode === "principal" ? <>
            <Field label="Interest rate per year (%)" id="installment-annual-rate"><Input type="number" inputMode="decimal" min="0" max="100" step="any" value={annualRate} placeholder="e.g. 15" onChange={event => setAnnualRate(event.target.value)} /></Field>
            <p className="text-xs text-text-secondary">Use the rate Shopee shows, or 0 for a 0% offer. Estimated with reducing-balance interest at the yearly rate ÷ 12 and equal months. The real amounts may differ because of day counts, promotions, fees and rounding. Check with Shopee before saving</p>
            <a href="https://help.shopee.co.th/portal/4/article/104115" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center text-xs text-text-brand underline">How SPayLater calculates interest</a>
          </> : <>
            {Number(count) > 1 ? <Field label="Regular payment from Shopee" id="installment-regular-payment" markOptional><AmountInput value={regularPayment} placeholder="0.00" onValueChange={({ value }) => setRegularPayment(value)} /></Field> : null}
            <p className="text-xs text-text-secondary">Enter the regular payment to use it for every payment except the last. The last payment takes what is left, so the total stays the same. Leave it empty to split evenly, which may not match Shopee’s schedule. No extra interest is added</p>
          </>}
          {calculation ? <div role="status" className="space-y-1 text-sm"><p>{calculationMode === "principal" ? "Estimate" : regularPayment.trim() && Number(count) > 1 ? "Using the payment you entered" : "Split evenly"} {formatCurrency(calculation.amounts[0])} / month · last payment {formatCurrency(calculation.amounts.at(-1)!)}</p><p>Total {formatCurrency(calculation.total)}{calculation.interest !== null ? ` · about ${formatCurrency(calculation.interest)} interest` : ""}</p></div> : null}
          {calculationError ? <Alert tone="danger" title={calculationError} /> : null}
          <Button type="button" variant="outline" disabled={!calculation || !dates.length} onClick={() => { if (calculation) { setAmounts(calculation.amounts.map(value => value.toFixed(2))); setPaymentAmount(""); setError(""); } }}>Fill in every payment</Button>
          <p className="text-xs text-text-secondary">This replaces every amount in the form. The plan is not saved yet, and you can still edit each payment</p>
        </div>}
      </Disclosure>
      </section>
      <section aria-labelledby="installment-terms-title" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 id="installment-terms-title" className="text-label-md">Payment schedule{dates.length ? ` (${dates.length})` : ""}</h3><p className="text-sm tabular-nums">Total <span className="font-semibold">{formatCurrency(Number.isFinite(totalCents) ? totalCents / 100 : 0)}</span></p></div>
        {/* wds-allow: the terms list scrolls inside the dialog from lg up; half the viewport keeps the summary in view */}
        {dates.length ? <ol className="divide-y rounded-container-sm border lg:max-h-[52svh] lg:overflow-y-auto">{dates.map((date, index) => <li key={index} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-3 px-3 py-2"><Label htmlFor={`installment-amount-${index}`} className="min-w-0 text-sm"><span>Payment {index + 1}<span className="block text-xs font-normal text-text-secondary">{formatDate(date)}{paidDates.has(date) ? " · paid" : ""}</span></span></Label><AmountInput id={`installment-amount-${index}`} aria-label={`Amount of payment ${index + 1}`} value={amountOf(date, index)} disabled={paidDates.has(date)} onValueChange={({ value }) => setAmounts(current => { const next = [...current]; next[index] = value; return next; })} /></li>)}</ol>
          : <p className="rounded-container-sm border p-3 text-sm text-text-secondary">Enter the first due date and number of payments, and the schedule appears here</p>}
        <Checkbox label="Track and set money aside for each payment" checked={active} onCheckedChange={value => setActive(value === true)} />
      {!active ? <p className="text-sm text-feedback-warning-foreground">While paused, no money is set aside for unpaid installments. The plan and its history are kept</p> : null}
      </section>
      </div>
      {error ? <Alert tone="danger" title={error} /> : null}
    </DialogForm>
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}

function InstallmentPaymentDialog({ plan, term, usedIds, demo, onClose, onSave }: { plan: InstallmentPlan; term: InstallmentTerm; usedIds: string[]; demo: boolean; onClose: () => void; onSave: (expense: Expense, adjustAmount: boolean) => Promise<void> }) {
  const [rows, setRows] = useState<Expense[]>([]); const [selected, setSelected] = useState("");
  const [search, setSearch] = useState(""); const [error, setError] = useState(""); const [loading, setLoading] = useState(true); const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [acceptActual, setAcceptActual] = useState(false);
  useEffect(() => {
    let active = true;
    const load = demo ? Promise.resolve(getDemoLedger().expenses) : getExpensesBetween(addDaysISO(term.dueDate, -31), addDaysISO(term.dueDate, 31));
    load.then(items => { if (active) { setRows(items); setLoading(false); setError(""); } }).catch(() => { if (active) { setLoading(false); setError("Could not load expenses. Please try again"); } });
    return () => { active = false; };
  }, [demo, attempt, term.dueDate]);
  const candidates = rows.filter(row => row.status === "confirmed" && !isInternalTransfer(row) && !usedIds.includes(row.id) && row.amount > 0 && row.expenseDate <= toBangkokISODate(new Date()) && Math.abs(Date.parse(row.expenseDate) - Date.parse(term.dueDate)) <= 31 * 86400000)
    .sort((a,b) => Number(b.analysis?.accountId === plan.accountId && !!plan.accountId) - Number(a.analysis?.accountId === plan.accountId && !!plan.accountId) || Number(Math.round(b.amount * 100) === Math.round(term.amount * 100)) - Number(Math.round(a.amount * 100) === Math.round(term.amount * 100)) || Math.abs(Date.parse(a.expenseDate) - Date.parse(term.dueDate)) - Math.abs(Date.parse(b.expenseDate) - Date.parse(term.dueDate)));
  const visible = candidates.filter(row => row.id === selected || `${row.merchantName ?? ""} ${row.note ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  const selectedExpense = candidates.find(row => row.id === selected);
  const differenceCents = selectedExpense ? Math.round(selectedExpense.amount * 100) - Math.round(term.amount * 100) : 0;
  async function submit(event: FormEvent) {
    event.preventDefault(); if (lock.current || !selectedExpense || (differenceCents !== 0 && !acceptActual)) return;
    lock.current = true; setBusy(true); setError("");
    try { await onSave(selectedExpense, differenceCents !== 0); onClose(); } catch (error) { setError(error instanceof Error ? error.message : "Could not link"); }
    finally { lock.current = false; setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !lock.current) onClose(); }}><DialogContent className="sm:max-w-lg" showCloseButton={!busy}>
    <DialogHeader><DialogTitle>Link payment</DialogTitle><DialogDescription>{plan.name} · due {formatDate(term.dueDate)} · {formatCurrency(term.amount)} · uses the existing expense, no new entry is created</DialogDescription></DialogHeader>
    <DialogForm onSubmit={submit} disabled={busy || loading} footer={<DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!selectedExpense || (differenceCents !== 0 && !acceptActual)}>{busy ? "Linking…" : differenceCents !== 0 ? "Use the amount paid and link" : "Link payment"}</Button></DialogFooter>}>
      <Field label="Search payments" id="installment-payment-search"><Input value={search} onChange={event => setSearch(event.target.value)} /></Field>
      <p className="text-xs text-text-secondary">Choose the entry that paid this installment in full. Confirmed expenses within 31 days before or after the due date are listed, exact amounts first. If the amount differs, confirm that you want to use it. Paying one installment in several parts is not supported yet</p>
      {visible.length ? <RadioGroup legend="Payment" legendHidden variant="card" value={selected} onValueChange={value => { setSelected(value); setAcceptActual(false); setError(""); }}>
        {visible.map(row => <Radio key={row.id} value={row.id} label={row.merchantName || formatCategory(row.category)} description={`${formatDate(row.expenseDate)} · ${formatCurrency(row.amount)}${row.source === "import_scb" ? " · SCB Statement" : ""}`} />)}
      </RadioGroup> : null}
      {selectedExpense && differenceCents !== 0 ? <div className="space-y-2 rounded-container-sm border p-3 text-sm"><p>Planned {formatCurrency(term.amount)} → paid {formatCurrency(selectedExpense.amount)}</p><p>difference {differenceCents > 0 ? "+" : "−"}{formatCurrency(Math.abs(differenceCents) / 100)}</p><Checkbox label="This entry paid the installment in full. Use the amount paid instead of the planned amount" checked={acceptActual} onCheckedChange={value => setAcceptActual(value === true)} /><p className="text-xs text-text-secondary">Only this installment changes. The others stay the same, the original entry is untouched and no extra expense is created</p></div> : null}
      {!loading && !visible.length ? <EmptyState size="sm" variant="no-results" title="No payments in this period yet" description="Try another search, or import a statement that includes the payment" /> : null}
      <Link href="/statements" className="inline-flex min-h-11 items-center text-sm text-text-brand underline">Import statement</Link>
      {loading ? <p role="status" className="text-sm">Loading expenses…</p> : null}
      {error ? <Alert tone="danger" title={error} action={!loading ? <Button type="button" variant="outline" disabled={busy} onClick={() => { setLoading(true); setAttempt(value => value + 1); }}>Reload expenses</Button> : undefined} /> : null}
    </DialogForm>
  </DialogContent></Dialog>;
}
