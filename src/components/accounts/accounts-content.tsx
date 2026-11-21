"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { InfoIcon } from "@pongpakbn/icons";
import Link from "next/link";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { useAuth } from "@/components/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/shared/date-picker";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { SignedAmount } from "@/components/shared/signed-amount";
import { createFinancialAccount, getFinancialAccounts, getAccountTransfers, recordAccountTransfer, removeAccountTransfer, setAccountOpeningBalance } from "@/lib/data/transaction-analysis";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import type { AccountTransfer, FinancialAccount } from "@/types/finance";
import { DemoBanner } from "@/components/shared/list-page";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { todayInBangkok } from "@/lib/dates";
import { accountActivity, accountBalance } from "@/lib/account-activity";
import { OpeningBalanceDialog } from "@/components/accounts/opening-balance-dialog";
import { RowMenu } from "@/components/shared/row-menu";
import { notify } from "@/lib/notify";
import { getDemoLedger } from "@/lib/demo-ledger";
import { getExpenses } from "@/lib/data/expenses";
import { getIncomes } from "@/lib/data/incomes";
import type { Expense, Income } from "@/types/finance";

function lastDayOfPreviousMonth() {
  const [y, m] = todayInBangkok().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
}
const thisMonth = () => `${todayInBangkok().slice(0, 7)}-01` as `${number}-${number}-01`;

// Sample mode (no Supabase): in-memory accounts and transfers so the page shows what it does instead
// of an empty screen. Kept at module level like the demo ledger: survives client navigation, resets on reload.
let demoAccounts: FinancialAccount[] = [
  { id: "acc-demo-1", name: "SCB ออมทรัพย์", openingBalance: 25_000, openingBalanceDate: lastDayOfPreviousMonth() },
  { id: "acc-demo-2", name: "กสิกร เงินเดือน" },
  { id: "acc-demo-3", name: "เงินสด" },
];
let demoTransfers: AccountTransfer[] = [
  { id: "trf-demo-1", fromAccountId: "acc-demo-2", toAccountId: "acc-demo-1", amount: 10_000, date: todayInBangkok().slice(0, 8) + "01", expenseId: null, incomeId: null },
];
const demoApi = {
  getRows: async (): Promise<{ expenses: Expense[]; incomes: Income[] }> => ({ expenses: getDemoLedger().expenses, incomes: getDemoLedger().incomes }),
  setOpeningBalance: async (id: string, balance: number | null, date: string | null) => { demoAccounts = demoAccounts.map(a => a.id === id ? { ...a, openingBalance: balance, openingBalanceDate: balance === null ? null : date } : a); },
  getFinancialAccounts: async () => demoAccounts,
  getAccountTransfers: async () => demoTransfers,
  createFinancialAccount: async (name: string) => { demoAccounts = [...demoAccounts, { id: `acc-demo-${crypto.randomUUID().slice(0, 8)}`, name: name.trim() }]; },
  recordAccountTransfer: async (from: string, to: string, amount: number, date: string) => {
    demoTransfers = [{ id: `trf-demo-${crypto.randomUUID().slice(0, 8)}`, fromAccountId: from, toAccountId: to, amount, date, expenseId: null, incomeId: null }, ...demoTransfers];
  },
  removeAccountTransfer: async (id: string) => { demoTransfers = demoTransfers.filter(t => t.id !== id); },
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
  createFinancialAccount: (name: string) => createFinancialAccount(name),
  recordAccountTransfer: (from: string, to: string, amount: number, date: string) => recordAccountTransfer(from, to, amount, date),
  removeAccountTransfer: (id: string) => removeAccountTransfer(id),
};

export function AccountsContent() {
  const { user, ready } = useAuth();
  const demo = ready && !user && !isSupabaseConfigured;
  const api = demo ? demoApi : realApi;
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [transfers, setTransfers] = useState<AccountTransfer[]>([]);
  const [monthRows, setMonthRows] = useState<{ expenses: Expense[]; incomes: Income[] } | null>(null);
  const confirmation = useConfirmedAction();
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState(""); const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [name, setName] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [amount, setAmount] = useState(""); const [date, setDate] = useState(toBangkokISODate(new Date()));
  const [removing, setRemoving] = useState<string | null>(null);
  const [balancing, setBalancing] = useState<FinancialAccount | null>(null);
  const [filter, setFilter] = useState<"all" | "incomplete" | "complete">("incomplete");
  const visibleTransfers = transfers.filter(t => filter === "all" || (filter === "complete" ? !!t.expenseId && !!t.incomeId : !t.expenseId || !t.incomeId));
  const load = useCallback(async () => {
    const [a, t] = await Promise.all([api.getFinancialAccounts(), api.getAccountTransfers()]);
    setAccounts(a); setTransfers(t); setLoaded(true);
    // Activity is extra: if the month's rows fail to load, the accounts and transfers still work.
    api.getRows(a.some(account => account.openingBalance != null)).then(setMonthRows, () => setMonthRows(null));
  }, [api]);
  // Synchronize the signed-in account with an asynchronous database read.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (ready && (user || demo)) void load().catch(() => setError("โหลดบัญชีไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและติดตั้ง migration 033")); }, [ready, user, demo, load]);
  function run(label: string, work: () => Promise<unknown>) {
    if (lock.current) return;
    confirmation.request({ title: "ยืนยัน" + label, description: label === "บันทึกเงินโอน" ? accountName(from) + " → " + accountName(to) + " · " + formatCurrency(Number(amount)) + " · " + formatDate(date) : label === "เพิ่มบัญชี" ? name.trim() : "รายการที่เชื่อมไว้จะกลับมานับเป็นรายรับ–รายจ่ายตามเดิม", successMessage: label + "สำเร็จแล้ว", action: async () => {
      lock.current = true; setBusy(true); setError("");
      try { await work(); setFeedback(label + "สำเร็จแล้ว"); try { await load(); } catch { setError("บันทึกสำเร็จแล้ว แต่โหลดรายการล่าสุดไม่สำเร็จ กรุณากดลองอีกครั้ง"); } }
      finally { lock.current = false; setBusy(false); }
    } });
  }
  const activity = monthRows ? accountActivity(accounts, monthRows.expenses, monthRows.incomes, transfers, thisMonth()) : null;
  const activityOf = (id: string) => activity?.rows.find(row => row.accountId === id);
  const balanceOf = (account: FinancialAccount) => monthRows ? accountBalance(account, monthRows.expenses, monthRows.incomes, transfers) : null;
  const balances = accounts.map(balanceOf);
  const knownTotal = balances.length && balances.every(b => b !== null) ? balances.reduce<number>((sum, b) => sum + Math.round(b! * 100), 0) / 100 : null;
  const accountName = (id: string) => accounts.find(a => a.id === id)?.name ?? "บัญชี";
  return <>
    <ActionFeedback message={feedback} />
    <PageHeader title="บัญชีและเงินโอน" description="บัญชีทั้งหมดเป็นของคุณ เงินโอนระหว่างกันจึงไม่ใช่รายรับหรือรายจ่าย" />
    <p className="mb-5 flex gap-3 rounded-container-md bg-background-subtle p-4 text-sm text-text-secondary"><InfoIcon className="mt-0.5 size-4 shrink-0 text-text-primary" aria-hidden="true" /><span>ตั้ง “ยอดตั้งต้น” ของแต่ละบัญชีจากเมนู … แล้วหน้านี้จะคำนวณยอดคงเหลือจากรายการที่ระบุบัญชีไว้และเงินโอน บัญชีที่ยังไม่ตั้งยอดจะแสดงแค่เงินเข้า–ออกของเดือนนี้ ยอดเงินจริงในตั้งค่าคือเงินรวมทุกบัญชี หากรายการโอนอยู่ใน Statement แล้ว ให้กด “จัดหมวด/เชื่อม” ที่รายการนั้นและเชื่อมทั้งสองขาเข้ารายการโอนเดียวกัน · <Link href="/settings/finance" className="text-text-link underline">อัปเดตยอดเงินจริง</Link></span></p>
    {demo ? <DemoBanner message="บัญชีและเงินโอนในหน้านี้เป็นตัวอย่าง การเปลี่ยนแปลงหายเมื่อรีเฟรช" /> : null}
    {!ready ? <p role="status">กำลังตรวจสอบบัญชี…</p> : !user && !demo ? <p>เข้าสู่ระบบและเชื่อมต่อฐานข้อมูลเพื่อจัดการบัญชี <Link href="/login?next=/accounts" className="text-text-brand underline">เข้าสู่ระบบ</Link></p> : <>
      {error && <div role="alert" className="mb-4 text-sm text-feedback-danger-foreground">{error} <Button variant="outline" size="sm" disabled={busy} onClick={() => { setError(""); void load().catch(() => setError("โหลดบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง")); }}>ลองอีกครั้ง</Button></div>}
      {!loaded && !error && <p role="status">กำลังโหลด…</p>}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card><CardContent className="space-y-4 pt-5"><h2 className="text-heading-sm">บัญชีของฉัน</h2>{activity && activity.unassigned > 0 ? <p className="text-xs text-text-secondary">เดือนนี้มี {activity.unassigned} รายการที่ยังไม่ระบุบัญชี ระบุได้ที่ปุ่มจัดหมวด/เชื่อมในรายละเอียดรายการ</p> : null}{knownTotal !== null ? <p className="text-sm">ยอดรวมทุกบัญชี <span className="font-semibold tabular-nums">{formatCurrency(knownTotal)}</span></p> : null}{accounts.length ? <ul className="divide-y rounded-container-sm border">{accounts.map((a, index) => <AccountRow key={a.id} account={a} balance={balances[index]} activity={activityOf(a.id)} onSetBalance={() => setBalancing(a)} onClearBalance={() => confirmation.request({ title: `ล้างยอดตั้งต้นของ ${a.name}?`, description: "บัญชีนี้จะกลับไปแสดงแค่เงินเข้า–ออกของเดือนนี้ ตั้งยอดใหม่ได้ทุกเมื่อ", confirmLabel: "ล้างยอด", successMessage: "ล้างยอดตั้งต้นแล้ว", action: async () => { await api.setOpeningBalance(a.id, null, null); await load(); } })} />)}</ul> : loaded ? <EmptyState size="sm" title="ยังไม่มีบัญชี" description="เพิ่มบัญชีแรก เช่น ธนาคาร เงินสด หรือบัตร แล้วใช้บันทึกเงินโอนระหว่างกันได้" /> : null}
          <form onSubmit={e => { e.preventDefault(); void run("เพิ่มบัญชี", async () => { await api.createFinancialAccount(name); setName(""); }); }} className="flex flex-wrap gap-2"><Input aria-label="ชื่อบัญชีใหม่" placeholder="เช่น SCB ออมทรัพย์ หรือเงินสด" required maxLength={60} value={name} onChange={e => setName(e.target.value)} disabled={!loaded || busy} /><Button type="submit" disabled={!loaded || busy}>เพิ่มบัญชี</Button></form>
        </CardContent></Card>
        <Card><CardContent className="space-y-4 pt-5"><h2 className="text-heading-sm">บันทึกเงินโอนระหว่างบัญชี</h2><p className="text-xs text-text-secondary">เก็บประวัติการโอน โดยไม่สร้างรายรับ–รายจ่ายเพิ่ม ภายหลังเชื่อมรายการจาก Statement เข้าประวัตินี้ได้</p>
          {loaded && accounts.length < 2 ? <p role="status" className="rounded-container-sm bg-background-subtle p-3 text-sm text-text-secondary">ต้องมีอย่างน้อย 2 บัญชีถึงจะบันทึกเงินโอนได้ เพิ่มบัญชีที่การ์ด “บัญชีของฉัน” ก่อน</p> : null}
          <form onSubmit={e => { e.preventDefault(); void run("บันทึกเงินโอน", async () => { await api.recordAccountTransfer(from, to, Number(amount), date); setAmount(""); }); }}><fieldset disabled={busy || !loaded || accounts.length < 2} className="space-y-3">
            <div className="block text-sm"><label htmlFor="transfer-from">จากบัญชี</label><FieldSelect id="transfer-from" required className="mt-1 w-full" value={from} onValueChange={setFrom} placeholder="เลือกต้นทาง" options={accounts.map(a => ({ value: a.id, label: a.name }))} /></div>
            <div className="block text-sm"><label htmlFor="transfer-to">ไปบัญชี</label><FieldSelect id="transfer-to" required className="mt-1 w-full" value={to} onValueChange={setTo} placeholder="เลือกปลายทาง" options={accounts.filter(a => a.id !== from).map(a => ({ value: a.id, label: a.name }))} /></div>
            <label className="block text-sm">จำนวนเงิน<Input required type="number" min="0.01" max="10000000" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} /></label>
            <label className="block text-sm">วันที่โอน<DatePicker value={date} onChange={setDate} /></label><Button type="submit">บันทึกเงินโอน</Button>
          </fieldset></form>
        </CardContent></Card>
      </div>
      <h2 className="mb-3 mt-8 text-heading-sm">ประวัติเงินโอน ({transfers.length})</h2>
      <SegmentedControl label="กรองการเชื่อมเงินโอน" className="mb-3" value={filter} onChange={setFilter} options={[["incomplete", "ยังเชื่อมไม่ครบ"], ["complete", "เชื่อมครบแล้ว"], ["all", "ทั้งหมด"]] as const} />
      {loaded && !transfers.length && <EmptyState size="sm" title="ยังไม่มีรายการโอน" description="เงินโอนระหว่างบัญชีที่บันทึกไว้จะแสดงที่นี่" />}
      {loaded && transfers.length > 0 && !visibleTransfers.length ? <p className="text-sm text-text-secondary">ไม่มีเงินโอนในสถานะนี้</p> : null}
      <ul className="space-y-3">{visibleTransfers.map(t => <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-container-sm border bg-surface-card p-4"><div><p>{accountName(t.fromAccountId)} → {accountName(t.toAccountId)}</p><p className="text-sm text-text-secondary">{formatDate(t.date)} · {formatCurrency(t.amount)} · ขาออก {t.expenseId ? "เชื่อมแล้ว" : "ยังไม่เชื่อม"} · ขาเข้า {t.incomeId ? "เชื่อมแล้ว" : "ยังไม่เชื่อม"}</p><div className="mt-2 flex flex-wrap gap-3 text-sm">{!t.expenseId ? <Link href="/expenses" className="text-text-brand underline">เลือกขาเงินออกจากรายจ่าย</Link> : null}{!t.incomeId ? <Link href="/incomes" className="text-text-brand underline">เลือกขาเงินเข้าจากรายรับ</Link> : null}</div><p className="mt-1 text-xs text-text-secondary">ที่รายการ กดจัดหมวด/เชื่อม → เงินโอน → เลือกเงินโอนเดิม</p></div>
        {removing === t.id ? <div className="space-y-2"><p className="text-sm">ยกเลิกแล้วรายการที่เคยเชื่อมจะกลับมานับเป็นรายรับ–รายจ่าย</p><Button disabled={busy} variant="destructive" onClick={() => void run("ยกเลิกการโอน", async () => { await api.removeAccountTransfer(t.id); setRemoving(null); })}>ยืนยันยกเลิก</Button> <Button disabled={busy} variant="outline" onClick={() => setRemoving(null)}>เก็บไว้</Button></div> : <Button variant="outline" disabled={busy} onClick={() => setRemoving(t.id)}>ยกเลิกการโอน</Button>}
      </li>)}</ul>
    </>}
    {balancing ? <OpeningBalanceDialog account={balancing} onClose={() => setBalancing(null)} onSave={async (balance, day) => { await api.setOpeningBalance(balancing.id, balance, day); notify.success(`ตั้งยอดของ ${balancing.name} แล้ว`); await load(); }} /> : null}
    {confirmation.confirmation}
  </>;
}

type Activity = ReturnType<typeof accountActivity>["rows"][number];

/** One account: name, current balance when an opening balance is set, otherwise this month's in/out. */
function AccountRow({ account, balance, activity, onSetBalance, onClearBalance }: { account: FinancialAccount; balance: number | null; activity: Activity | undefined; onSetBalance: () => void; onClearBalance: () => void }) {
  const hasOpening = account.openingBalance != null;
  return <li className="flex items-center gap-3 p-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-container-sm bg-background-subtle text-sm font-semibold" aria-hidden="true">{account.name.trim().charAt(0)}</span>
    <span className="min-w-0 flex-1">
      <span className="block font-medium">{account.name}</span>
      {activity ? <span className="block text-xs tabular-nums text-text-secondary">เดือนนี้ เข้า {formatCurrency(activity.moneyIn + activity.transferIn)} · ออก {formatCurrency(activity.moneyOut + activity.transferOut)}</span> : null}
      {hasOpening ? <span className="block text-xs text-text-secondary">ตั้งต้น {formatCurrency(account.openingBalance!)} ณ สิ้นวัน {formatDate(account.openingBalanceDate!)}</span> : null}
    </span>
    <span className="shrink-0 text-right">
      {balance !== null ? <><span className="block font-semibold tabular-nums">{balance < 0 ? "−" : ""}{formatCurrency(Math.abs(balance))}</span><span className="block text-xs text-text-secondary">ยอดคงเหลือ</span></>
        : activity ? <><SignedAmount amount={Math.abs(activity.net)} sign={activity.net < 0 ? "−" : activity.net > 0 ? "+" : ""} /><span className="block text-xs text-text-secondary">{activity.entries} รายการเดือนนี้</span></> : null}
    </span>
    <RowMenu label={`ตัวเลือกของบัญชี ${account.name}`} items={[
      { label: hasOpening ? "แก้ยอดตั้งต้น" : "ตั้งยอดตั้งต้น", onSelect: onSetBalance },
      ...(hasOpening ? [{ label: "ล้างยอดตั้งต้น", destructive: true, onSelect: onClearBalance }] : []),
    ]} />
  </li>;
}
