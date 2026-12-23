"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckIcon } from "@pongpakbn/icons";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Alert, AmountInput, Field } from "@pongpakbn/ui";
import { DatePicker } from "@/components/shared/date-picker";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import { getExpenses } from "@/lib/data/expenses";
import { clearRefundLink, getAccountTransfers, getFinancialAccounts, linkTransferLeg, recordAccountTransfer, recordRefund, removeAccountTransfer, saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { getDemoAccounts, getDemoTransfers } from "@/lib/demo-accounts";
import { clearDemoRefundLink, getDemoLedger, linkDemoTransferLeg, recordDemoRefund, recordDemoTransferLink, removeDemoTransferLink, saveDemoTransactionAnalysis } from "@/lib/demo-ledger";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate, formatCategory } from "@/lib/format";
import { accountOptionLabel, sortAccounts } from "@/lib/account-kinds";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";
import { storedLabel } from "@/lib/stored-labels";

export function TransactionAnalysisPanel({ row, direction, demo = false, onClose, onSaved, onDirtyChange }: { row: Expense | Income; direction: "expense" | "income"; demo?: boolean; onClose: () => void; onSaved: (message: string) => void; /** Whether anything was changed or filled in; lets a host ask before discarding it. */ onDirtyChange?: (dirty: boolean) => void }) {
  const [accounts, setAccounts] = useState<FinancialAccount[]>(() => demo ? getDemoAccounts() : []);
  const [transfers, setTransfers] = useState<AccountTransfer[]>(() => demo ? getDemoTransfers() : []);
  const [expenses, setExpenses] = useState<Expense[]>(() => demo && direction === "income" ? getDemoLedger().expenses : []);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const confirmation = useConfirmedAction();
  const [category, setCategory] = useState(row.analysis?.category ?? "");
  const originalCategory = "expenseDate" in row ? row.category : row.incomeType;
  const [account, setAccount] = useState(row.analysis?.accountId ?? "");
  // The side of a transfer that is this row's own account is already known (money out leaves it, money in arrives at it).
  const ownAccount = row.analysis?.accountId ?? "";
  const initialFrom = direction === "expense" ? ownAccount : "", initialTo = direction === "income" ? ownAccount : "";
  const [from, setFrom] = useState(initialFrom); const [to, setTo] = useState(initialTo);
  const [transfer, setTransfer] = useState("");
  const [expense, setExpense] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundDate, setRefundDate] = useState(toBangkokISODate(new Date()));
  const [task, setTask] = useState<"category" | "transfer" | "refund">("category");
  const dirty = category !== (row.analysis?.category ?? "") || account !== (row.analysis?.accountId ?? "") || from !== initialFrom || to !== initialTo || transfer !== "" || expense !== "" || refundAmount !== "";
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  const date = "expenseDate" in row ? row.expenseDate : row.incomeDate;
  const normal = !row.analysis || row.analysis.kind === "normal";
  useEffect(() => {
    if (demo) return;
    let active = true;
    Promise.all([getFinancialAccounts(), getAccountTransfers(), direction === "income" ? getExpenses("all") : Promise.resolve([])])
      .then(([a, t, e]) => { if (active) { setAccounts(a); setTransfers(t); setExpenses(e); } })
      .catch(() => { if (active) setError("Could not load the data. Check your connection and that migration 033 is installed"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [demo, direction]);
  function run(label: string, work: () => Promise<unknown>, confirm = true) {
    if (lock.current || loading) return;
    const action = async () => {
      lock.current = true; setBusy(true); setError("");
      try { await work(); onSaved(label + "Done"); onClose(); }
      finally { lock.current = false; setBusy(false); }
    };
    if (confirm) confirmation.request({ title: "Confirm" + label, description: formatDate(date) + " · " + formatCurrency(row.amount) + "\n" + label + "Updates the figures in reports", successMessage: label + "Done", action });
    else void action().catch(error => setError(error instanceof Error ? error.message : "Could not save. Please try again"));
  }
  // Hidden (archived) accounts stay selectable only where this row already uses them.
  const accountOptions = sortAccounts(accounts).filter(a => !a.archivedAt || a.id === row.analysis?.accountId).map(a => ({ value: a.id, label: accountOptionLabel(a) }));
  // The refund amount is plain text now, so the 0.01 .. original amount range is checked here instead of by the input.
  const refundAmountValue = Number(refundAmount);
  const refundAmountError = direction === "expense" && refundAmount !== "" && !(refundAmountValue >= 0.01 && refundAmountValue <= row.amount) ? `Enter an amount from 0.01 to ${formatCurrency(row.amount)}` : undefined;
  const matchingTransfers = transfers.filter(t => !(direction === "expense" ? t.expenseId : t.incomeId) && Math.round(t.amount * 100) === Math.round(row.amount * 100) && Math.abs(Date.parse(t.date) - Date.parse(date)) <= 3 * 86400000);
  // The row's own account is fixed on its side; the other side must be a different account (same rule as TransferDialog).
  const fromOptions = ownAccount && direction === "income" ? accountOptions.filter(o => o.value !== ownAccount) : accountOptions;
  const toOptions = (ownAccount && direction === "expense" ? accountOptions.filter(o => o.value !== ownAccount) : accountOptions).filter(o => o.value !== from);
  const lackAccounts = !transfer && accountOptions.length < 2;
  function submitTransfer() {
    if (!transfer && (!from || !to)) return setError("Choose the from and to accounts first");
    if (!transfer && from === to) return setError("The from and to accounts must be different");
    setError("");
    void run("Link as transfer", async () => {
      const expenseId = direction === "expense" ? row.id : null, incomeId = direction === "income" ? row.id : null;
      if (demo) { if (transfer) linkDemoTransferLeg(transfer, direction, row.id); else recordDemoTransferLink(from, to, row.amount, date, expenseId, incomeId); }
      else if (transfer) await linkTransferLeg(transfer, direction, row.id); else await recordAccountTransfer(from, to, row.amount, date, expenseId, incomeId);
    });
  }
  const content = <div className="space-y-4">
    {demo && <p className="text-sm text-text-secondary">Demo mode: you can categorize and link transfers or refunds right away (kept on this device and reset when you reload)</p>}
    {loading && <p role="status">Loading accounts and entries…</p>}
    {error && <Alert tone="danger" title={error} />}
    <fieldset disabled={loading || busy} className="space-y-5">
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) ? <SegmentedControl label="Choose what to do" fullWidth value={task} onChange={setTask} options={[["category", "Category"], ["transfer", "Transfer"], ["refund", "Refund"]] as const} /> : null}
      {task === "category" && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("Save report category", async () => { if (demo) saveDemoTransactionAnalysis(direction, row.id, category || null, account || null, null); else await saveTransactionAnalysis(direction, row.id, category || null, account || null, null); }, false); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <p id="tx-category-label" className="text-label-md">Category for reports</p>
            <div role="group" aria-labelledby="tx-category-label" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(direction === "expense" ? CATEGORIES : INCOME_TYPES).map(c => {
                const selected = category === c;
                return <button key={c} type="button" aria-pressed={selected} onClick={() => setCategory(selected ? "" : c)} className={`wds-focus-ring flex min-h-11 items-center justify-between gap-2 rounded-container-md border px-3 py-2 text-left text-sm transition-colors ${selected ? "relative border-control-checked bg-gradient-to-br from-background-brand-subtle to-surface-card pr-7 font-medium text-text-primary" : "border-border-subtle bg-surface-card text-text-secondary hover:border-border-strong"}`}>
                  <span className="min-w-0 break-words">{storedLabel(c)}</span>
                  {selected ? <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-control-checked text-control-checked-foreground"><CheckIcon size="inherit" strokeWidth={2.5} className="text-xs" aria-hidden="true" /></span> : null}
                  {!category && c === originalCategory ? <span className="shrink-0 rounded-full border border-dashed border-border-default bg-background-subtle px-2 text-caption text-text-secondary dark:border-disabled-border">original</span> : null}
                </button>;
              })}
            </div>
            <p className="text-xs text-text-secondary">Original category: {formatCategory(originalCategory)} (none selected = use the original)</p>
          </div>
          {!ownAccount && row.analysis?.kind !== "transfer" ? <Field label="Account" id="tx-account" hint="This entry has no account yet. You can choose it once; after that it stays with that account and cannot be changed"><FieldSelect id="tx-account" className="w-full" value={account} onValueChange={setAccount} emptyLabel="Not set" options={accountOptions} /></Field> : null}
        </div>
        <DialogFooter className="pt-3"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit">{busy ? "Saving…" : "Save changes"}</Button></DialogFooter>
      </form>}
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) && <>
        {task === "transfer" && matchingTransfers.length === 0 && accountOptions.length < 2 && <section className="border-t pt-4 dark:border-disabled-border"><h3 className="text-label-md">Transfer between your own accounts</h3>
          <div className="mt-3 space-y-3 rounded-container-sm border bg-background-subtle p-4 dark:border-disabled-border dark:bg-surface-card">
            <p className="text-sm">You need at least 2 accounts to link a transfer between them (you have {accountOptions.length})</p>
            <Button variant="outline" render={<Link href="/wallet?view=manage" />}>Add an account</Button>
          </div>
          <DialogFooter className="mt-3 border-t pt-3 dark:border-disabled-border"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button></DialogFooter>
        </section>}
        {task === "transfer" && !(matchingTransfers.length === 0 && accountOptions.length < 2) && <section className="border-t pt-4 dark:border-disabled-border"><h3 className="text-label-md">Transfer between your own accounts</h3><form noValidate className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); submitTransfer(); }}>
          <p className="text-xs text-text-secondary">Does not count as income or spending and does not change your total. Link both the outgoing and incoming entries to the same transfer</p>
          {matchingTransfers.length > 0 ? <Field label="Link to an existing transfer" id="tx-transfer"><FieldSelect id="tx-transfer" className="w-full" value={transfer} onValueChange={setTransfer} emptyLabel="Create a new transfer from this amount" options={matchingTransfers.map(t => ({ value: t.id, label: `${t.date} · ${accounts.find(a => a.id === t.fromAccountId)?.name} → ${accounts.find(a => a.id === t.toAccountId)?.name} · ${formatCurrency(t.amount)}` }))} /></Field> : null}
          {!transfer && <div className="grid gap-3 sm:grid-cols-2"><Field label="From account" hint={ownAccount && direction === "expense" ? "This entry’s account" : undefined} id="tx-from"><FieldSelect id="tx-from" className="w-full" value={from} disabled={(!!ownAccount && direction === "expense") || lackAccounts} onValueChange={v => { setFrom(v); if (v === to) setTo(""); }} placeholder={lackAccounts ? "No other accounts yet" : "Choose source"} options={fromOptions} /></Field><Field label="To account" hint={ownAccount && direction === "income" ? "This entry’s account" : undefined} id="tx-to"><FieldSelect id="tx-to" className="w-full" value={to} disabled={(!!ownAccount && direction === "income") || lackAccounts} onValueChange={setTo} placeholder={lackAccounts ? "No other accounts yet" : "Choose destination"} options={toOptions} /></Field></div>}
          <DialogFooter className="border-t pt-3 dark:border-disabled-border"><div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:mr-auto"><Link href="/wallet?view=manage" className="text-xs text-text-brand underline">Add or view my accounts</Link>{lackAccounts ? <span className="text-xs text-text-secondary">You need at least 2 accounts to link a transfer</span> : null}</div><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={!transfer && (lackAccounts || !from || !to || from === to)}>Link as transfer</Button></DialogFooter>
        </form></section>}
        {task === "refund" && <section className="border-t pt-4 dark:border-disabled-border"><h3 className="text-label-md">{direction === "income" ? "This income is a refund of an expense" : "Add a refund for this expense"}</h3><form noValidate className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); if (direction === "income" && !expense) return setError("Choose the original expense first"); setError(""); void run("Link refund", async () => {
            const input = direction === "income" ? { incomeId: row.id } : { amount: Number(refundAmount), date: refundDate };
            const expenseId = direction === "income" ? expense : row.id;
            if (demo) recordDemoRefund(expenseId, input); else await recordRefund(expenseId, input);
          }); }}>
          <p className="text-xs text-text-secondary">A refund lowers net expenses in the month you receive it. If the money received is already recorded, open that income entry and link it from there, so it is not added twice</p>
          {direction === "income" ? <Field label="Original expense" id="tx-expense"><FieldSelect id="tx-expense" className="w-full" value={expense} onValueChange={setExpense} placeholder="Choose expense" options={expenses.filter(e => e.status === "confirmed" && !isInternalTransfer(e) && e.expenseDate <= date && e.amount >= row.amount).map(e => ({ value: e.id, label: `${e.expenseDate} · ${e.merchantName || formatCategory(e.category)} · ${formatCurrency(e.amount)}` }))} /></Field> : <div className="grid gap-3 sm:grid-cols-2"><Field label="Amount refunded" id="tx-refund-amount" required error={refundAmountError}><AmountInput value={refundAmount} onValueChange={({ value }) => setRefundAmount(value)} /></Field><Field label="Date refunded" id="tx-refund-date"><DatePicker id="tx-refund-date" value={refundDate} onChange={setRefundDate} /></Field></div>}
          <DialogFooter className="border-t pt-3 dark:border-disabled-border"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={direction === "expense" && (!refundAmount.trim() || !!refundAmountError)}>{direction === "income" ? "Link refund" : "Record refund received"}</Button></DialogFooter>
        </form></section>}
      </>}
      {!normal && <form className="space-y-3 border-t pt-4 dark:border-disabled-border" onSubmit={e => { e.preventDefault(); void run("Unlink this entry", async () => {
            if (demo) { if (row.analysis?.kind === "refund") clearDemoRefundLink(row.id); else removeDemoTransferLink(row.analysis!.transferId!); }
            else if (row.analysis?.kind === "refund") await clearRefundLink(row.id); else await removeAccountTransfer(row.analysis!.transferId!);
          }); }}><p className="text-sm">{row.analysis?.kind === "transfer" ? "This entry is a transfer. Unlinking it makes both sides count as income and spending again" : "This entry is a refund. Unlinking it makes the money received count as income again"}</p><DialogFooter className="border-t pt-3 dark:border-disabled-border"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit">Unlink this entry</Button></DialogFooter></form>}
    </fieldset>
  </div>;
  return <>{content}{confirmation.confirmation}</>;
}
