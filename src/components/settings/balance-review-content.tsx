"use client";

import { DatabaseIcon, LockIcon } from "@pongpakbn/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { SectionCard, Alert } from "@pongpakbn/ui";
import { EmptyState } from "@/components/shared/empty-state";
import { ListLoadingCard } from "@/components/shared/list-page";
import { Card, CardContent } from "@/components/ui/card";
import { loadFinanceSnapshot, type FinanceSnapshot } from "@/lib/data/dashboard-core";
import { saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { toBangkokISODate } from "@/lib/finance-calc";
import { isInternalTransfer, relationToBalance } from "@/lib/transaction-analysis";
import { formatCurrency, formatDate, formatCategory } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";
import { plural } from "@/lib/plural";

export function BalanceReviewContent() {
  const [feedback, setFeedback] = useState("");
  const [lastReview, setLastReview] = useState<{ direction: "expense" | "income"; row: Expense | Income; anchor: string } | null>(null);
  const { ready, user } = useAuth(); const [snapshot, setSnapshot] = useState<FinanceSnapshot | null>(null);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const lock = useRef(false);
  const load = useCallback(async () => { const now = new Date(); const next = await loadFinanceSnapshot(toBangkokISODate(now).slice(0, 7) + "-01", now); setSnapshot(next); return next; }, []);
  // Synchronize the signed-in account with an asynchronous database read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready && user) void load().catch(() => setError("Could not load the data. Check your connection and migration 033")); }, [ready, user, load]);
  async function review(direction: "expense" | "income", row: Expense | Income, choice: "included" | "after") {
    if (lock.current || !snapshot?.financialSettings) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await saveTransactionAnalysis(direction, row.id, row.analysis?.category ?? null, row.analysis?.accountId ?? null, choice);
      setLastReview({ direction, row, anchor: snapshot.financialSettings.balanceAsOf });
      setFeedback("Saved · you can change your last choice if it was wrong");
      try { await load(); } catch { setError("Saved, but the latest entries could not be loaded. Please try again"); }
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save. Please try again"); }
    finally { lock.current = false; setBusy(false); }
  }
  async function undoLast() {
    if (lock.current || !lastReview) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const latest = await load();
      if (latest.financialSettings?.balanceAsOf !== lastReview.anchor) throw new Error("The reference balance has changed. Check the entries against the latest balance again");
      const row = (lastReview.direction === "expense" ? latest.expenses : latest.incomes).find(item => item.id === lastReview.row.id);
      if (!row) throw new Error("That entry was not found. Please reload the entries");
      await saveTransactionAnalysis(lastReview.direction, row.id, row.analysis?.category ?? null, row.analysis?.accountId ?? null, "auto");
      setLastReview(null); setFeedback("The entry is back in the list to check again");
      try { await load(); } catch { setError("Choice undone, but the entries could not be loaded. Please try again"); }
    } catch (error) { setError(error instanceof Error ? error.message : "Could not undo the choice"); }
    finally { lock.current = false; setBusy(false); }
  }
  const settings = snapshot?.financialSettings;
  const day = settings ? toBangkokISODate(new Date(settings.balanceAsOf)) : "";
  const accountsMode = settings?.balanceSource === "accounts";
  const rows: { direction: "expense" | "income"; row: Expense | Income; label: string; date: string }[] = snapshot && !accountsMode ? [
    ...snapshot.expenses.filter(e => e.status === "confirmed").map(row => ({ direction: "expense" as const, row, label: row.merchantName || formatCategory(row.category), date: row.expenseDate })),
    ...snapshot.incomes.map(row => ({ direction: "income" as const, row, label: formatCategory(row.incomeType), date: row.incomeDate })),
  ].filter(({ row, date }) => settings && date <= toBangkokISODate(new Date()) && !isInternalTransfer(row) && relationToBalance(row, date, settings.balanceAsOf, day) === "review") : [];
  return <><ActionFeedback message={feedback} /><PageHeader back={{ href: "/settings/finance", label: "Settings · Finances" }} title="Check entries against your actual balance" description="Shows only entries where it is unclear if they happened before or after you checked the balance" />
    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login is a route handler that redirects off-site */}
    {!ready ? <p role="status">Checking your account…</p> : !user ? <Card><CardContent><EmptyState icon={<LockIcon className="size-6" aria-hidden="true" />} title="Sign in to check your balance" description="Checking entries against your actual balance uses the data in your account" action={<a href="/auth/login?next=/balance-review" className={buttonVariants()}>Sign in</a>} /></CardContent></Card> : <>
      {error && <Alert role="alert" tone="danger" title={error} action={<Button variant="outline" disabled={busy} onClick={() => { setError(""); void load().catch(() => setError("Could not load. Please try again")); }}>Try again</Button>} />}
      {!snapshot && !error && <ListLoadingCard rows={3} />}
      {accountsMode ? <p className="text-sm text-text-secondary">The balance now comes from your accounts, so there is no need to check entries one by one. If some entries have no account, tag them on the <Link href="/expenses?account=none" className="text-text-link underline">expenses page</Link> or <Link href="/incomes?account=none" className="text-text-link underline">income page</Link></p> : null}
      {snapshot && !settings && <Card><CardContent><EmptyState icon={<DatabaseIcon className="size-6" aria-hidden="true" />} title="No actual balance set yet" description="Set your actual balance first, then check entries from the day you checked it" action={<Link href="/settings/finance" className={buttonVariants()}>Set actual balance</Link>} /></CardContent></Card>}
      {settings && <SectionCard title={`${plural(rows.length, "entry", "entries")} left to check`} description={`Balance set: ${formatCurrency(settings.currentBalance)} on ${new Date(settings.balanceAsOf).toLocaleString("en-GB", { timeZone: "Asia/Bangkok" })}`}>
        <p className="mb-2 text-sm text-text-secondary">For example, if you had 1,000 baht after buying a coffee, choose “Already in the balance” for the coffee. If you bought it after checking, choose “After the balance” and it will be taken off the 1,000 baht</p>
        {rows.length === 0 && <EmptyState size="sm" variant="cleared" title="All checked" description="Every entry is marked as in the balance or not" action={<Link href="/" className={buttonVariants({ variant: "outline" })}>Back to safe to spend</Link>} />}
        <ul className="-my-1 divide-y">{rows.map(({ direction, row, label, date }) => <li key={direction + row.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p>{label} · {direction === "expense" ? "Money out" : "Money in"} {formatCurrency(row.amount)}</p><p className="text-xs text-text-secondary">{formatDate(date)}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void review(direction, row, "included")}>Already in the balance</Button><Button disabled={busy} onClick={() => void review(direction, row, "after")}>After the balance</Button></div></li>)}</ul>
      </SectionCard>}
    </>}
    {lastReview && lastReview.anchor === settings?.balanceAsOf ? <Button className="mt-4" variant="outline" disabled={busy} onClick={() => void undoLast()}>Change last choice · {formatCurrency(lastReview.row.amount)}</Button> : null}
  </>;
}
