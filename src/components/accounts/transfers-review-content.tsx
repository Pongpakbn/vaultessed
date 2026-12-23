"use client";

import { Label } from "@/components/ui/label";
import { ShuffleIcon } from "@pongpakbn/icons";
import Link from "next/link";
import { useRef, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { EmptyState } from "@/components/shared/empty-state";
import { ListLoadingCard } from "@/components/shared/list-page";
import { FieldSelect } from "@/components/shared/field-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionCard, Alert } from "@pongpakbn/ui";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { useTransferSuggestions } from "@/hooks/use-transfer-suggestions";
import { accountOptionLabel, sortAccounts } from "@/lib/account-kinds";
import { linkTransferPairs, recordAccountTransfer } from "@/lib/data/transaction-analysis";
import { recordDemoTransferLink } from "@/lib/demo-ledger";
import { formatCurrency, formatDate } from "@/lib/format";
import type { TransferPair, TransferSingle } from "@/lib/transfer-matching";
import type { FinancialAccount } from "@/types/finance";
import { plural } from "@/lib/plural";

const HINT_LABEL = { own_transfer: "Transfer between own accounts", card_payment: "Credit card payment", wallet_topup: "E-wallet top-up", cash_withdrawal: "Cash withdrawal" } as const;
const text = (row: { statementOrigin?: { description: string } | null; merchantName?: string | null; note: string | null }) => row.statementOrigin?.description || row.merchantName || row.note || "No details";

/** Entries that are probably one transfer between the user's own accounts. Nothing is linked until the user confirms. */
export function TransfersReviewContent() {
  const state = useTransferSuggestions();
  const confirmation = useConfirmedAction();
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [counterpart, setCounterpart] = useState<Record<string, string>>({});
  const demo = state.status === "ready" && state.demo;
  const accounts = state.status === "ready" ? state.accounts : [];
  const nameOf = (id: string | null | undefined) => accounts.find(a => a.id === id)?.name ?? "Account";

  async function guarded(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save. Please try again"); } finally { lock.current = false; setBusy(false); }
  }
  const toInput = (p: TransferPair) => ({ from: p.expense.analysis!.accountId!, to: p.income.analysis!.accountId!, amount: p.expense.amount, date: p.expense.expenseDate, expenseId: p.expense.id, incomeId: p.income.id });
  const demoLink = (pairs: TransferPair[]) => pairs.forEach(p => { const i = toInput(p); recordDemoTransferLink(i.from, i.to, i.amount, i.date, i.expenseId, i.incomeId); });
  const link = (pairs: TransferPair[], message: string) => guarded(async () => {
    if (demo) { demoLink(pairs); setFeedback(`${message} ${plural(pairs.length, "entry", "entries")} (demo mode)`); state.reload(); return; }
    const n = await linkTransferPairs(pairs.map(toInput));
    setFeedback(`${message} ${plural(n, "entry", "entries")}`); state.reload();
  });
  const dismiss = (expenseId: string | null, incomeId: string | null) => guarded(async () => {
    const problem = await state.dismiss(expenseId, incomeId);
    setFeedback(problem ? "Hidden, but this will not be remembered after a reload: " + problem : "Got it. This will not be suggested again");
  });
  const saveSingle = (single: TransferSingle) => guarded(async () => {
    const other = counterpart[single.row.id] ?? single.counterpartId ?? "";
    if (!other) throw new Error("Choose the other account first");
    const own = single.row.analysis!.accountId!;
    const date = single.direction === "expense" ? single.row.expenseDate : single.row.incomeDate;
    if (demo) {
      if (single.direction === "expense") recordDemoTransferLink(own, other, single.row.amount, date, single.row.id, null);
      else recordDemoTransferLink(other, own, single.row.amount, date, null, single.row.id);
      setFeedback("Recorded as a transfer (demo mode)"); state.reload(); return;
    }
    if (single.direction === "expense") await recordAccountTransfer(own, other, single.row.amount, date, single.row.id, null);
    else await recordAccountTransfer(other, own, single.row.amount, date, null, single.row.id);
    setFeedback("Recorded as a transfer"); state.reload();
  });
  const confirmAll = (pairs: TransferPair[]) => confirmation.request({
    title: `Confirm ${plural(pairs.length, "transfer")}?`,
    description: `${pairs.slice(0, 12).map(p => `${formatDate(p.expense.expenseDate)} · ${nameOf(p.expense.analysis?.accountId)} → ${nameOf(p.income.analysis?.accountId)} · ${formatCurrency(p.expense.amount)}`).join("\n")}${pairs.length > 12 ? `\n… and ${pairs.length - 12} more` : ""}\nThese entries will no longer count as income or spending. You can undo a transfer on the accounts page`,
    confirmLabel: "Confirm all", successMessage: "Transfer confirmed",
    action: async () => {
      if (demo) { demoLink(pairs); setFeedback(`${plural(pairs.length, "transfer")} confirmed (demo mode)`); state.reload(); return; }
      await linkTransferPairs(pairs.map(toInput)); setFeedback(`${plural(pairs.length, "transfer")} confirmed`); state.reload();
    },
  });

  const ready = state.status === "ready" ? state : null;
  const total = ready ? ready.suggestions.confident.length + ready.suggestions.ambiguous.length + ready.suggestions.singles.length : 0;
  const options = (list: FinancialAccount[]) => sortAccounts(list.filter(a => !a.archivedAt)).map(a => ({ value: a.id, label: accountOptionLabel(a) }));
  return <>
    <ActionFeedback message={feedback} />
    <PageHeader back={{ href: "/wallet?view=manage", label: "Accounts & transfers" }} title="Possible transfers" description="Money moved between your own accounts is not income or spending. Review and confirm one pair at a time, or the whole group" />
    {state.status === "loading" ? <ListLoadingCard rows={3} /> : null}
    {state.status === "error" ? <Alert role="alert" tone="danger" title="Could not load entries" action={<Button variant="outline" size="sm" onClick={state.reload}>Try again</Button>} /> : null}
    {error ? <Alert role="alert" tone="danger" className="mb-4" title={error} /> : null}
    {ready && accounts.filter(a => !a.archivedAt).length < 2 ? <Card><CardContent><EmptyState icon={<ShuffleIcon className="size-6" aria-hidden="true" />} title="You need at least 2 accounts" description="Add accounts on the accounts page and tag your entries, and transfers between them will be found for you" action={<Link href="/wallet?view=manage" className="text-text-link underline">Go to accounts</Link>} /></CardContent></Card> : null}
    {ready && accounts.filter(a => !a.archivedAt).length >= 2 && total === 0 ? <Card><CardContent><EmptyState icon={<ShuffleIcon className="size-6" aria-hidden="true" />} title="No possible transfers" description="Only entries with an account are checked: same amount, different accounts, no more than 3 days apart. Tag more entries on the expenses and income pages" /></CardContent></Card> : null}
    {ready && ready.suggestions.confident.length > 0 ? <SectionCard className="mb-6" title={`Clear matches (${ready.suggestions.confident.length})`} description="One expense and one income entry that match only each other" action={<Button disabled={busy || confirmation.busy} onClick={() => confirmAll(ready.suggestions.confident)}>Confirm all ({ready.suggestions.confident.length})</Button>}>
      <ul className="divide-y">{ready.suggestions.confident.map(p => <PairRow key={`${p.expense.id}${p.income.id}`} pair={p} nameOf={nameOf} busy={busy} onConfirm={() => void link([p], "Confirm transfers")} onDismiss={() => void dismiss(p.expense.id, p.income.id)} />)}</ul>
    </SectionCard> : null}
    {ready && ready.suggestions.ambiguous.length > 0 ? <SectionCard className="mb-6" title={`Several possible matches (${ready.suggestions.ambiguous.length})`} description="Other entries have a similar amount and date. Choose the right pair yourself; these cannot be confirmed all at once">
      <ul className="divide-y">{ready.suggestions.ambiguous.map(p => <PairRow key={`${p.expense.id}${p.income.id}`} pair={p} nameOf={nameOf} busy={busy} onConfirm={() => void link([p], "Confirm transfers")} onDismiss={() => void dismiss(p.expense.id, p.income.id)} />)}</ul>
    </SectionCard> : null}
    {ready && ready.suggestions.singles.length > 0 ? <SectionCard className="mb-6" title={`One side only (${ready.suggestions.singles.length})`} description="The text says money moved between your own accounts, but the other side was not found. Choose the other account and record it as a transfer">
      <ul className="divide-y">{ready.suggestions.singles.map(s => {
        const own = s.row.analysis!.accountId!;
        const date = s.direction === "expense" ? s.row.expenseDate : s.row.incomeDate;
        return <li key={s.row.id} className="flex flex-wrap items-end justify-between gap-3 py-4">
          <div className="min-w-0 flex-1"><p className="break-words font-medium">{text(s.row)}</p><p className="text-sm text-text-secondary">{formatDate(date)} · {nameOf(own)} · {s.direction === "expense" ? "Money out" : "Money in"} {formatCurrency(s.row.amount)} · {HINT_LABEL[s.hint]}</p></div>
          <div className="w-56"><Label className="text-xs text-text-secondary" htmlFor={`counterpart-${s.row.id}`}>{s.direction === "expense" ? "To account" : "From account"}</Label><FieldSelect id={`counterpart-${s.row.id}`} className="w-full" value={counterpart[s.row.id] ?? s.counterpartId ?? ""} disabled={busy} onValueChange={v => setCounterpart(c => ({ ...c, [s.row.id]: v }))} placeholder="Choose account" options={options(accounts).filter(o => o.value !== own)} /></div>
          <div className="flex gap-2"><Button variant="ghost" disabled={busy} onClick={() => void dismiss(s.direction === "expense" ? s.row.id : null, s.direction === "income" ? s.row.id : null)}>Not a transfer</Button><Button disabled={busy} onClick={() => void saveSingle(s)}>Record as transfer</Button></div>
        </li>;
      })}</ul>
    </SectionCard> : null}
    {ready ? <p className="text-xs text-text-secondary">Dismissed something and want it suggested again? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void guarded(async () => { await state.clearDismissals(); setFeedback("Dismissed suggestions cleared"); })}>Show dismissed suggestions</Button>{!ready.dismissalsSaved && !ready.demo ? " · Dismissals are not remembered after a reload until migration 046 is installed" : ""}</p> : null}
    {confirmation.confirmation}
  </>;
}

function PairRow({ pair, nameOf, busy, onConfirm, onDismiss }: { pair: TransferPair; nameOf: (id: string | null | undefined) => string; busy: boolean; onConfirm: () => void; onDismiss: () => void }) {
  const { expense, income } = pair;
  return <li className="flex flex-wrap items-center justify-between gap-3 py-4">
    <div className="min-w-0 flex-1">
      <p className="font-medium">{nameOf(expense.analysis?.accountId)} → {nameOf(income.analysis?.accountId)} · <span className="tabular-nums">{formatCurrency(expense.amount)}</span></p>
      <p className="break-words text-sm text-text-secondary">Out {formatDate(expense.expenseDate)} · {text(expense)}</p>
      <p className="break-words text-sm text-text-secondary">In {formatDate(income.incomeDate)} · {text(income)}</p>
    </div>
    <div className="flex gap-2"><Button variant="ghost" disabled={busy} onClick={onDismiss}>Not a transfer</Button><Button disabled={busy} onClick={onConfirm}>Confirm transfer</Button></div>
  </li>;
}
