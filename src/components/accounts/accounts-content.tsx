"use client";

import { WalletViewSwitch } from "@/components/wallet/wallet-view-switch";
import { AccountKindIcon } from "@/components/shared/account-kind-icon";
import { PlusIcon, ShuffleIcon } from "@pongpakbn/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Disclosure, ActionMenu, SectionCard, Alert } from "@pongpakbn/ui";
import { SignedAmount } from "@/components/shared/signed-amount";
import Link from "next/link";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { WALLET_TITLE } from "@/lib/navigation";
import { useAddIntent } from "@/hooks/use-add-intent";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { createFinancialAccount, getFinancialAccounts, getAccountTransfers, recordAccountTransfer, removeFinancialAccount, restoreFinancialAccount, setAccountOpeningBalance, setDefaultAccount, updateFinancialAccount } from "@/lib/data/transaction-analysis";
import { formatCurrency, formatDate } from "@/lib/format";
import type { AccountDetails, AccountTransfer, FinancialAccount } from "@/types/finance";
import { todayInBangkok } from "@/lib/dates";
import { accountActivity, accountsTotal, effectiveAccountBalance, sameDayUncounted } from "@/lib/account-activity";
import { OpeningBalanceDialog } from "@/components/accounts/opening-balance-dialog";
import { AccountDialog } from "@/components/accounts/account-dialog";
import { TransferDialog } from "@/components/accounts/transfer-dialog";
import { accountDetailLine, defaultAccount, sortAccounts } from "@/lib/account-kinds";
import { notify } from "@/lib/notify";
import { getDemoLedger } from "@/lib/demo-ledger";
import { addDemoAccount, addDemoTransfer, getDemoAccounts, getDemoTransfers, removeDemoAccount, restoreDemoAccount, setDemoDefaultAccount, setDemoOpeningBalance, updateDemoAccount } from "@/lib/demo-accounts";
import { getExpenses } from "@/lib/data/expenses";
import { getIncomes } from "@/lib/data/incomes";
import type { Expense, Income } from "@/types/finance";
import { plural } from "@/lib/plural";

const thisMonth = () => `${todayInBangkok().slice(0, 7)}-01` as `${number}-${number}-01`;

const demoApi = {
  getRows: async (): Promise<{ expenses: Expense[]; incomes: Income[] }> => ({ expenses: getDemoLedger().expenses, incomes: getDemoLedger().incomes }),
  setOpeningBalance: async (id: string, balance: number | null, date: string | null) => setDemoOpeningBalance(id, balance, date),
  getFinancialAccounts: async () => getDemoAccounts(),
  getAccountTransfers: async () => getDemoTransfers(),
  createFinancialAccount: async (details: AccountDetails) => addDemoAccount(details),
  updateFinancialAccount: async (id: string, details: AccountDetails) => updateDemoAccount(id, details),
  removeFinancialAccount: async (id: string) => removeDemoAccount(id),
  restoreFinancialAccount: async (id: string) => restoreDemoAccount(id),
  setDefaultAccount: async (id: string) => setDemoDefaultAccount(id),
  recordAccountTransfer: async (from: string, to: string, amount: number, date: string) => addDemoTransfer(from, to, amount, date),
};
const realApi = {
  // Balances need every row since the earliest opening date, so read all rows when any account has one;
  // otherwise only this month (for the in/out line).
  getRows: async (all: boolean) => {
    const month = thisMonth();
    const [expenses, incomes] = await Promise.all([getExpenses(all ? "all" : month), getIncomes(all ? undefined : month)]);
    return { expenses, incomes };
  },
  setOpeningBalance: (id: string, balance: number | null, date: string | null) => setAccountOpeningBalance(id, balance, date),
  getFinancialAccounts,
  getAccountTransfers,
  createFinancialAccount: (details: AccountDetails) => createFinancialAccount(details),
  updateFinancialAccount: (id: string, details: AccountDetails) => updateFinancialAccount(id, details),
  removeFinancialAccount: (id: string) => removeFinancialAccount(id),
  restoreFinancialAccount: (id: string) => restoreFinancialAccount(id),
  setDefaultAccount: (id: string) => setDefaultAccount(id),
  recordAccountTransfer: (from: string, to: string, amount: number, date: string) => recordAccountTransfer(from, to, amount, date),
};

export function AccountsContent() {
  const { user, ready, authConfigured } = useAuth();
  const demo = ready && !user && !authConfigured;
  const api = demo ? demoApi : realApi;
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [transfers, setTransfers] = useState<AccountTransfer[]>([]);
  const [monthRows, setMonthRows] = useState<{ expenses: Expense[]; incomes: Income[] } | null>(null);
  const confirmation = useConfirmedAction();
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState(""); const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [editing, setEditing] = useState<FinancialAccount | "new" | null>(null);
  const [transferring, setTransferring] = useState(false);
  const [balancing, setBalancing] = useState<FinancialAccount | null>(null);
  const load = useCallback(async () => {
    const [a, t] = await Promise.all([api.getFinancialAccounts(), api.getAccountTransfers()]);
    setAccounts(a); setTransfers(t); setLoaded(true);
    // Activity is extra: if the month's rows fail to load, the accounts and transfers still work.
    api.getRows(a.some(account => account.openingBalance != null)).then(setMonthRows, () => setMonthRows(null));
  }, [api]);
  // Synchronize the signed-in account with an asynchronous database read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready && (user || demo)) void load().catch(() => setError("Could not load accounts. Check your connection and that migration 033 is installed")); }, [ready, user, demo, load]);
  /** Reload after a write; the dialog or confirmation that made the write shows its own errors. */
  async function saved(message: string) {
    setFeedback(message);
    try { await load(); } catch { setError("Saved, but the latest entries could not be loaded. Please try again"); }
  }
  async function guarded(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await work(); } finally { lock.current = false; setBusy(false); }
  }
  const visibleAccounts = sortAccounts(accounts.filter(a => !a.archivedAt));
  const hasDefaultSupport = accounts.some(a => a.isDefault !== undefined);
  const hiddenAccounts = accounts.filter(a => a.archivedAt);
  const today = todayInBangkok();
  const activity = monthRows ? accountActivity(accounts, monthRows.expenses, monthRows.incomes, transfers, thisMonth()) : null;
  const activityOf = (id: string) => activity?.rows.find(row => row.accountId === id);
  const balanceOf = (account: FinancialAccount) => monthRows ? effectiveAccountBalance(account, monthRows.expenses, monthRows.incomes, transfers, today) : null;
  const balances = visibleAccounts.map(balanceOf);
  const totalInfo = monthRows ? accountsTotal(accounts, monthRows.expenses, monthRows.incomes, transfers, today) : null;
  const knownTotal = totalInfo?.status === "ready" ? totalInfo.total : null;
  const accountName = (id: string) => accounts.find(a => a.id === id)?.name ?? "Account";
  const requestRemoveAccount = (a: FinancialAccount) => confirmation.request({
    title: `Delete ${a.name}?`,
    description: `If this account has transfers or entries tagged to it, it will be hidden instead of deleted. Its history and balance stay intact and you can show it again later${(() => { const b = balanceOf(a); return b ? `\nThis account still has a balance of ${b < 0 ? "−" : ""}${formatCurrency(Math.abs(b))}. If hidden, it will not count in the total or in safe to spend` : ""; })()}`,
    confirmLabel: "Delete account", destructive: true,
    action: () => guarded(async () => {
      const outcome = await api.removeFinancialAccount(a.id);
      await saved(outcome === "archived" ? `${a.name} was hidden because it has history` : `${a.name} deleted`);
    }),
  });
  const makeDefault = (a: FinancialAccount) => void guarded(async () => { await api.setDefaultAccount(a.id); await saved(`${a.name} is now the default account`); })
    .catch(cause => setError(cause instanceof Error ? cause.message : "Could not set the default account"));
  const restore = (a: FinancialAccount) => void guarded(async () => { await api.restoreFinancialAccount(a.id); await saved(`${a.name} is shown again`); })
    .catch(cause => setError(cause instanceof Error ? cause.message : "Could not show the account again"));
  const signedIn = ready && (user || demo);
  // The mobile + button arrives as /wallet?view=manage&add=1.
  useAddIntent(() => setEditing("new"));
  return <>
    <ActionFeedback message={feedback} />
    <PageHeader title={WALLET_TITLE} tabs={<WalletViewSwitch />} description="All of these accounts are yours, so moving money between them is not income or spending" action={signedIn ? <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={!loaded || busy || visibleAccounts.length < 2} onClick={() => setTransferring(true)}><ShuffleIcon className="size-4" aria-hidden="true" />Record transfer</Button>
      <Button disabled={!loaded || busy} onClick={() => setEditing("new")}><PlusIcon className="size-4" aria-hidden="true" />Add account</Button>
    </div> : undefined} />
    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login redirects off-site to Workspace SSO */}
    {!ready ? <p role="status">Checking your account…</p> : !user && !demo ? <p>Sign in and connect a database to manage accounts <a href="/auth/login?next=/wallet%3Fview%3Dmanage" className="text-text-brand underline">Sign in</a></p> : <>
      {error && <Alert role="alert" tone="danger" className="mb-4" title={error} action={<Button variant="outline" size="sm" disabled={busy} onClick={() => { setError(""); void load().catch(() => setError("Could not load accounts. Please try again")); }}>Try again</Button>} />}
      {!loaded && !error && <p role="status">Loading…</p>}
      <SectionCard title="My accounts" description={<>Set an “opening balance” from each account’s … menu and this page will work out the current balance</>}><div className="space-y-4">
        <Disclosure summary="How balances are calculated"><p className="mt-2">Current balance = opening balance + entries tagged to the account + transfers. An account without an opening balance only shows money in and out this month. The actual balance in Settings is the total of all accounts. If a transfer is already in a statement, open that entry, choose “Categorize”, and link both sides to the same transfer · <Link href="/settings/finance" className="text-text-link underline">Update actual balance</Link></p></Disclosure>
        {hasDefaultSupport && visibleAccounts.length && !defaultAccount(accounts) ? <p className="text-xs text-text-secondary">No default account yet. Choose one from an account’s … menu; new entries will use it by default</p> : null}
        {activity && activity.unassigned > 0 && visibleAccounts.length ? <p className="text-xs text-text-secondary">This month has {plural(activity.unassigned, "entry", "entries")} without an account. <Link href="/expenses?account=none" className="text-text-link underline">View expenses</Link> · <Link href="/incomes?account=none" className="text-text-link underline">View income</Link> and tag several at once</p> : null}
        {knownTotal !== null ? <p className="text-sm">Total of all accounts <span className="font-semibold tabular-nums">{knownTotal < 0 ? "−" : ""}{formatCurrency(Math.abs(knownTotal))}</span>{totalInfo?.status === "ready" && totalInfo.unassignedCounted > 0 ? <span className="text-xs text-text-secondary"> · includes {plural(totalInfo.unassignedCounted, "entry", "entries")} without an account</span> : null}</p> : null}
        {visibleAccounts.length ? <ul className="divide-y rounded-container-sm border">{visibleAccounts.map((a, index) => <AccountRow key={a.id} account={a} balance={balances[index]} sameDay={monthRows ? sameDayUncounted(a, monthRows.expenses, monthRows.incomes, transfers) : 0} activity={activityOf(a.id)}
          onEdit={() => setEditing(a)} onMakeDefault={() => makeDefault(a)} onRemove={() => requestRemoveAccount(a)} onSetBalance={() => setBalancing(a)}
          onClearBalance={() => confirmation.request({ title: "Clear opening balance?", description: `${a.name} will go back to showing only money in and out this month. You can set a new balance at any time`, confirmLabel: "Clear balance", successMessage: "Opening balance cleared", action: async () => { await api.setOpeningBalance(a.id, null, null); await load(); } })} />)}</ul>
          : loaded ? <EmptyState size="sm" title="No accounts yet" description="Choose “Add account” above, such as a bank account, card or cash, then record transfers between them" /> : null}
        {hiddenAccounts.length ? <Disclosure summary={`Hidden accounts (${hiddenAccounts.length})`}>
          <ul className="mt-2 divide-y rounded-container-sm border">{hiddenAccounts.map(a => <li key={a.id} className="flex items-center justify-between gap-3 p-3"><span className="min-w-0"><span className="block">{a.name}</span><span className="block text-xs text-text-secondary">Hidden because it has transfers or entries</span></span>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => restore(a)}>Show again</Button></li>)}</ul>
        </Disclosure> : null}
      </div></SectionCard>
    </>}
    {editing ? <AccountDialog account={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSave={async details => {
      if (editing === "new") { await api.createFinancialAccount(details); await saved(`${details.name} added`); }
      else { await api.updateFinancialAccount(editing.id, details); await saved(`${details.name} saved`); }
    }} /> : null}
    {transferring ? <TransferDialog accounts={visibleAccounts} onClose={() => setTransferring(false)} onSave={async (from, to, amount, date) => {
      await api.recordAccountTransfer(from, to, amount, date);
      await saved(`Transfer recorded: ${accountName(from)} → ${accountName(to)} ${formatCurrency(amount)}`);
    }} /> : null}
    {balancing ? <OpeningBalanceDialog account={balancing} onClose={() => setBalancing(null)} onSave={async (balance, day) => { await api.setOpeningBalance(balancing.id, balance, day); notify.success(`Balance set for ${balancing.name}`); await load(); }} /> : null}
    {confirmation.confirmation}
  </>;
}

type Activity = ReturnType<typeof accountActivity>["rows"][number];

/** One account: name, current balance when an opening balance is set, otherwise this month's in/out. */
function AccountRow({ account, balance, sameDay, activity, onEdit, onMakeDefault, onRemove, onSetBalance, onClearBalance }: { account: FinancialAccount; balance: number | null; sameDay: number; activity: Activity | undefined; onEdit: () => void; onMakeDefault: () => void; onRemove: () => void; onSetBalance: () => void; onClearBalance: () => void }) {
  const detail = accountDetailLine(account);
  const hasOpening = account.openingBalance != null;
  return <li className="flex items-center gap-3 p-3">
    {/* Not a link: this view is for managing accounts (the ... menu). Card details are on the "My cards" view. */}
    {/* On phones the balance goes under the name (indented past the icon); side by side it squeezed the name to one word per line. */}
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 sm:flex-nowrap">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-container-sm bg-background-subtle text-sm font-semibold" aria-hidden="true"><AccountKindIcon kind={account.kind} className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{account.name}{account.isDefault ? <span className="ml-2 rounded-container-sm bg-background-subtle px-1.5 py-0.5 text-xs font-normal text-text-secondary">Default</span> : null}</span>
        {detail ? <span className="block text-xs text-text-secondary">{detail}</span> : null}
        {activity ? <span className="block text-xs tabular-nums text-text-secondary">This month: in {formatCurrency(activity.moneyIn + activity.transferIn)} · out {formatCurrency(activity.moneyOut + activity.transferOut)}</span> : null}
        {hasOpening ? <span className="block text-xs text-text-secondary">Opening {formatCurrency(account.openingBalance!)} at the end of {formatDate(account.openingBalanceDate!)}</span> : null}
        {sameDay > 0 ? <span className="block text-xs text-feedback-warning-foreground">{plural(sameDay, "entry", "entries")} dated {formatDate(account.openingBalanceDate!)} not counted (the opening balance already includes that day)</span> : null}
      </span>
      <span className="w-full shrink-0 pl-12 sm:w-auto sm:pl-0 sm:text-right">
        {balance !== null ? <><span className="block font-semibold tabular-nums">{balance < 0 ? "−" : ""}{formatCurrency(Math.abs(balance))}</span><span className="block text-xs text-text-secondary">Current balance</span></>
          : activity ? <><SignedAmount amount={Math.abs(activity.net)} sign={activity.net < 0 ? "-" : activity.net > 0 ? "+" : "none"} /><span className="block text-xs text-text-secondary">{plural(activity.entries, "entry", "entries")} this month</span></> : null}
      </span>
    </div>
    <ActionMenu label={`Options for ${account.name}`} items={[
      { label: "Edit account", onSelect: onEdit },
      ...(account.isDefault === false ? [{ label: "Set as default", onSelect: onMakeDefault }] : []),
      { label: hasOpening ? "Edit opening balance" : "Set opening balance", onSelect: onSetBalance },
      ...(hasOpening ? [{ label: "Clear opening balance", destructive: true, onSelect: onClearBalance }] : []),
      { label: "Delete account", destructive: true, onSelect: onRemove },
    ]} />
  </li>;
}
