"use client";

import { Alert } from "@pongpakbn/ui";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { accountsTotal, type AccountsTotal } from "@/lib/account-activity";
import { updateBalanceSource } from "@/lib/data/financial-settings";
import type { FinanceSnapshot } from "@/lib/data/dashboard-core";
import { todayInBangkok } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { BalanceSource } from "@/types/finance";
import { plural } from "@/lib/plural";

/**
 * Chooses whether Safe-to-Spend uses the balance typed in below or the total of the accounts. The user switches
 * on purpose, after seeing both numbers: it is never changed behind their back, and the typed balance is kept.
 */
export function BalanceSourceSection({ source, manualBalance, ledger, onChanged }: { source: BalanceSource; manualBalance: number | null; ledger: Pick<FinanceSnapshot, "accounts" | "expenses" | "incomes" | "transfers">; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The page's snapshot already holds every entry since the oldest opening balance, so the total is worked out from it
  // here instead of reading the whole ledger a second time. Caveat: when the accounts could not be read and the balance
  // does not depend on them, the snapshot has none, and this shows "no accounts".
  const total: AccountsTotal = useMemo(
    () => accountsTotal(ledger.accounts, ledger.expenses, ledger.incomes, ledger.transfers, todayInBangkok()),
    [ledger.accounts, ledger.expenses, ledger.incomes, ledger.transfers],
  );
  async function choose(next: BalanceSource) {
    if (busy) return;
    setBusy(true); setError("");
    try { await updateBalanceSource(next); notify.success(next === "accounts" ? "Now using the total of your accounts" : "Now using the balance you entered"); onChanged(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not change the balance source. Please try again"); }
    finally { setBusy(false); }
  }
  const ready = total.status === "ready" ? total : null;
  const blocked = total.status === "missing"
    ? `Set the opening balance of ${plural(total.missing.length, "more account")}: ${total.missing.map(a => a.name).join(", ")}`
    : total.status === "none" ? "No accounts yet. Add an account and set its opening balance first" : null;
  return <SettingsSection title="Balance source" description="Choose if safe to spend is worked out from a balance you enter, or from the total of all your accounts">
    <div className="space-y-3 text-sm">
      <p>Now using: <span className="font-medium">{source === "accounts" ? "Total of accounts" : "Balance you entered"}</span></p>
      {ready ? <div className="rounded-container-sm border p-3 tabular-nums">
        <p>Balance you entered (updated to now) {manualBalance == null ? "—" : formatCurrency(manualBalance)}</p>
        <p>Total of {plural(ready.accounts, "account")} {formatCurrency(ready.total)}</p>
        {manualBalance != null ? <p className="text-text-secondary">difference {formatCurrency(Math.abs(ready.total - manualBalance))}</p> : null}
      </div> : null}
      {ready && ready.ambiguous > 0 ? <p className="text-feedback-warning-foreground">{plural(ready.ambiguous, "entry", "entries")} without an account, dated between your accounts’ opening balances, not in the total yet <Link href="/expenses?account=none" className="underline">Tag accounts</Link></p> : null}
      {blocked && source === "manual" ? <p className="text-text-secondary">{blocked} <Link href="/wallet?view=manage" className="text-text-link underline">Go to accounts</Link></p> : null}
      {error ? <Alert role="alert" tone="danger" title={error} /> : null}
      {source === "manual"
        ? <Button type="button" variant="outline" disabled={busy || !ready} onClick={() => void choose("accounts")}>{busy ? "Saving…" : "Use total of accounts"}</Button>
        : <Button type="button" variant="outline" disabled={busy} onClick={() => void choose("manual")}>{busy ? "Saving…" : "Go back to the balance you entered"}</Button>}
    </div>
  </SettingsSection>;
}
