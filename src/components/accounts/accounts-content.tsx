"use client";

import { WalletViewSwitch } from "@/components/wallet/wallet-view-switch";
import { AccountKindIcon } from "@/components/shared/account-kind-icon";
import { PlusIcon, ShuffleIcon } from "@pongpakbn/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Disclosure, SignedAmount, ActionMenu, SectionCard, Alert } from "@pongpakbn/ui";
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
  useEffect(() => { if (ready && (user || demo)) void load().catch(() => setError("โหลดบัญชีไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและติดตั้ง migration 033")); }, [ready, user, demo, load]);
  /** Reload after a write; the dialog or confirmation that made the write shows its own errors. */
  async function saved(message: string) {
    setFeedback(message);
    try { await load(); } catch { setError("บันทึกสำเร็จแล้ว แต่โหลดรายการล่าสุดไม่สำเร็จ กรุณากดลองอีกครั้ง"); }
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
  const accountName = (id: string) => accounts.find(a => a.id === id)?.name ?? "บัญชี";
  const requestRemoveAccount = (a: FinancialAccount) => confirmation.request({
    title: `ลบบัญชี ${a.name}?`,
    description: `ถ้าบัญชีนี้มีเงินโอนหรือรายการที่ระบุบัญชีไว้ ระบบจะซ่อนบัญชีแทนการลบ ประวัติและยอดเดิมยังอยู่ครบ และแสดงกลับได้ภายหลัง${(() => { const b = balanceOf(a); return b ? `
บัญชีนี้ยังมียอด ${b < 0 ? "−" : ""}${formatCurrency(Math.abs(b))} ถ้าซ่อน ยอดนี้จะไม่ถูกนับในยอดรวมและเงินที่ใช้ได้` : ""; })()}`,
    confirmLabel: "ลบบัญชี", destructive: true,
    action: () => guarded(async () => {
      const outcome = await api.removeFinancialAccount(a.id);
      await saved(outcome === "archived" ? `ซ่อนบัญชี ${a.name} แล้ว เพราะมีประวัติอยู่` : `ลบบัญชี ${a.name} แล้ว`);
    }),
  });
  const makeDefault = (a: FinancialAccount) => void guarded(async () => { await api.setDefaultAccount(a.id); await saved(`ตั้ง ${a.name} เป็นบัญชีหลักแล้ว`); })
    .catch(cause => setError(cause instanceof Error ? cause.message : "ตั้งบัญชีหลักไม่สำเร็จ"));
  const restore = (a: FinancialAccount) => void guarded(async () => { await api.restoreFinancialAccount(a.id); await saved(`แสดงบัญชี ${a.name} กลับแล้ว`); })
    .catch(cause => setError(cause instanceof Error ? cause.message : "แสดงบัญชีกลับไม่สำเร็จ"));
  const signedIn = ready && (user || demo);
  // The mobile + button arrives as /wallet?view=manage&add=1.
  useAddIntent(() => setEditing("new"));
  return <>
    <ActionFeedback message={feedback} />
    <PageHeader title={WALLET_TITLE} tabs={<WalletViewSwitch />} description="บัญชีทั้งหมดเป็นของคุณ เงินโอนระหว่างกันจึงไม่ใช่รายรับหรือรายจ่าย" action={signedIn ? <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={!loaded || busy || visibleAccounts.length < 2} onClick={() => setTransferring(true)}><ShuffleIcon className="size-4" aria-hidden="true" />บันทึกเงินโอน</Button>
      <Button disabled={!loaded || busy} onClick={() => setEditing("new")}><PlusIcon className="size-4" aria-hidden="true" />เพิ่มบัญชี</Button>
    </div> : undefined} />
    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login redirects off-site to Workspace SSO */}
    {!ready ? <p role="status">กำลังตรวจสอบบัญชี…</p> : !user && !demo ? <p>เข้าสู่ระบบและเชื่อมต่อฐานข้อมูลเพื่อจัดการบัญชี <a href="/auth/login?next=/wallet%3Fview%3Dmanage" className="text-text-brand underline">เข้าสู่ระบบ</a></p> : <>
      {error && <Alert role="alert" tone="danger" className="mb-4" title={error} action={<Button variant="outline" size="sm" disabled={busy} onClick={() => { setError(""); void load().catch(() => setError("โหลดบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง")); }}>ลองอีกครั้ง</Button>} />}
      {!loaded && !error && <p role="status">กำลังโหลด…</p>}
      <SectionCard title="บัญชีของฉัน" description={<>ตั้ง “ยอดตั้งต้น” จากเมนู … ของแต่ละบัญชี แล้วหน้านี้จะคำนวณยอดคงเหลือให้</>}><div className="space-y-4">
        <Disclosure summary="วิธีคำนวณยอด"><p className="mt-2">ยอดคงเหลือ = ยอดตั้งต้น + รายการที่ระบุบัญชีไว้ + เงินโอน บัญชีที่ยังไม่ตั้งยอดจะแสดงแค่เงินเข้า–ออกของเดือนนี้ ยอดเงินจริงในตั้งค่าคือเงินรวมทุกบัญชี ถ้ารายการโอนอยู่ใน Statement แล้ว ให้กด “จัดหมวด/เชื่อม” ที่รายการนั้น แล้วเชื่อมทั้งสองขาเข้ารายการโอนเดียวกัน · <Link href="/settings/finance" className="text-text-link underline">อัปเดตยอดเงินจริง</Link></p></Disclosure>
        {hasDefaultSupport && visibleAccounts.length && !defaultAccount(accounts) ? <p className="text-xs text-text-secondary">ยังไม่มีบัญชีหลัก เลือกจากเมนู … ของบัญชี ระบบจะใช้บัญชีหลักเป็นค่าเริ่มต้นตอนบันทึกรายการ</p> : null}
        {activity && activity.unassigned > 0 && visibleAccounts.length ? <p className="text-xs text-text-secondary">เดือนนี้มี {activity.unassigned} รายการที่ยังไม่ระบุบัญชี <Link href="/expenses?account=none" className="text-text-link underline">ดูรายจ่าย</Link> · <Link href="/incomes?account=none" className="text-text-link underline">ดูรายรับ</Link> แล้วระบุบัญชีทีละหลายรายการได้</p> : null}
        {knownTotal !== null ? <p className="text-sm">ยอดรวมทุกบัญชี <span className="font-semibold tabular-nums">{knownTotal < 0 ? "−" : ""}{formatCurrency(Math.abs(knownTotal))}</span>{totalInfo?.status === "ready" && totalInfo.unassignedCounted > 0 ? <span className="text-xs text-text-secondary"> · รวมรายการที่ยังไม่ระบุบัญชี {totalInfo.unassignedCounted} รายการ</span> : null}</p> : null}
        {visibleAccounts.length ? <ul className="divide-y rounded-container-sm border">{visibleAccounts.map((a, index) => <AccountRow key={a.id} account={a} balance={balances[index]} sameDay={monthRows ? sameDayUncounted(a, monthRows.expenses, monthRows.incomes, transfers) : 0} activity={activityOf(a.id)}
          onEdit={() => setEditing(a)} onMakeDefault={() => makeDefault(a)} onRemove={() => requestRemoveAccount(a)} onSetBalance={() => setBalancing(a)}
          onClearBalance={() => confirmation.request({ title: `ล้างยอดตั้งต้นของ ${a.name}?`, description: "บัญชีนี้จะกลับไปแสดงแค่เงินเข้า–ออกของเดือนนี้ ตั้งยอดใหม่ได้ทุกเมื่อ", confirmLabel: "ล้างยอด", successMessage: "ล้างยอดตั้งต้นแล้ว", action: async () => { await api.setOpeningBalance(a.id, null, null); await load(); } })} />)}</ul>
          : loaded ? <EmptyState size="sm" title="ยังไม่มีบัญชี" description="กด “เพิ่มบัญชี” ด้านบน เช่น บัญชีธนาคาร บัตร หรือเงินสด แล้วใช้บันทึกเงินโอนระหว่างกันได้" /> : null}
        {hiddenAccounts.length ? <Disclosure summary={`บัญชีที่ซ่อนไว้ (${hiddenAccounts.length})`}>
          <ul className="mt-2 divide-y rounded-container-sm border">{hiddenAccounts.map(a => <li key={a.id} className="flex items-center justify-between gap-3 p-3"><span className="min-w-0"><span className="block">{a.name}</span><span className="block text-xs text-text-secondary">ซ่อนไว้เพราะมีประวัติเงินโอนหรือรายการ</span></span>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => restore(a)}>แสดงกลับ</Button></li>)}</ul>
        </Disclosure> : null}
      </div></SectionCard>
    </>}
    {editing ? <AccountDialog account={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSave={async details => {
      if (editing === "new") { await api.createFinancialAccount(details); await saved(`เพิ่มบัญชี ${details.name} แล้ว`); }
      else { await api.updateFinancialAccount(editing.id, details); await saved(`บันทึกบัญชี ${details.name} แล้ว`); }
    }} /> : null}
    {transferring ? <TransferDialog accounts={visibleAccounts} onClose={() => setTransferring(false)} onSave={async (from, to, amount, date) => {
      await api.recordAccountTransfer(from, to, amount, date);
      await saved(`บันทึกเงินโอน ${accountName(from)} → ${accountName(to)} ${formatCurrency(amount)} แล้ว`);
    }} /> : null}
    {balancing ? <OpeningBalanceDialog account={balancing} onClose={() => setBalancing(null)} onSave={async (balance, day) => { await api.setOpeningBalance(balancing.id, balance, day); notify.success(`ตั้งยอดของ ${balancing.name} แล้ว`); await load(); }} /> : null}
    {confirmation.confirmation}
  </>;
}

type Activity = ReturnType<typeof accountActivity>["rows"][number];

/** One account: name, current balance when an opening balance is set, otherwise this month's in/out. */
function AccountRow({ account, balance, sameDay, activity, onEdit, onMakeDefault, onRemove, onSetBalance, onClearBalance }: { account: FinancialAccount; balance: number | null; sameDay: number; activity: Activity | undefined; onEdit: () => void; onMakeDefault: () => void; onRemove: () => void; onSetBalance: () => void; onClearBalance: () => void }) {
  const detail = accountDetailLine(account);
  const hasOpening = account.openingBalance != null;
  return <li className="flex items-center gap-3 p-3">
    {/* Not a link: this view is for managing accounts (the ... menu). Card details are on the "บัตรของฉัน" view. */}
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-container-sm bg-background-subtle text-sm font-semibold" aria-hidden="true"><AccountKindIcon kind={account.kind} className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{account.name}{account.isDefault ? <span className="ml-2 rounded-container-sm bg-background-subtle px-1.5 py-0.5 text-xs font-normal text-text-secondary">บัญชีหลัก</span> : null}</span>
        {detail ? <span className="block text-xs text-text-secondary">{detail}</span> : null}
        {activity ? <span className="block text-xs tabular-nums text-text-secondary">เดือนนี้ เข้า {formatCurrency(activity.moneyIn + activity.transferIn)} · ออก {formatCurrency(activity.moneyOut + activity.transferOut)}</span> : null}
        {hasOpening ? <span className="block text-xs text-text-secondary">ตั้งต้น {formatCurrency(account.openingBalance!)} ณ สิ้นวัน {formatDate(account.openingBalanceDate!)}</span> : null}
        {sameDay > 0 ? <span className="block text-xs text-feedback-warning-foreground">{sameDay} รายการวันที่ {formatDate(account.openingBalanceDate!)} ยังไม่นับในยอด (ยอดตั้งต้นรวมวันนั้นไว้แล้ว)</span> : null}
      </span>
      <span className="shrink-0 text-right">
        {balance !== null ? <><span className="block font-semibold tabular-nums">{balance < 0 ? "−" : ""}{formatCurrency(Math.abs(balance))}</span><span className="block text-xs text-text-secondary">ยอดคงเหลือ</span></>
          : activity ? <><SignedAmount amount={Math.abs(activity.net)} sign={activity.net < 0 ? "-" : activity.net > 0 ? "+" : "none"} /><span className="block text-xs text-text-secondary">{activity.entries} รายการเดือนนี้</span></> : null}
      </span>
    </div>
    <ActionMenu label={`ตัวเลือกของบัญชี ${account.name}`} items={[
      { label: "แก้ไขบัญชี", onSelect: onEdit },
      ...(account.isDefault === false ? [{ label: "ตั้งเป็นบัญชีหลัก", onSelect: onMakeDefault }] : []),
      { label: hasOpening ? "แก้ยอดตั้งต้น" : "ตั้งยอดตั้งต้น", onSelect: onSetBalance },
      ...(hasOpening ? [{ label: "ล้างยอดตั้งต้น", destructive: true, onSelect: onClearBalance }] : []),
      { label: "ลบบัญชี", destructive: true, onSelect: onRemove },
    ]} />
  </li>;
}
