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
import { formatCurrency, formatDate } from "@/lib/format";
import { accountOptionLabel, sortAccounts } from "@/lib/account-kinds";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";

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
      .catch(() => { if (active) setError("โหลดข้อมูลไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและติดตั้ง migration 033"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [demo, direction]);
  function run(label: string, work: () => Promise<unknown>, confirm = true) {
    if (lock.current || loading) return;
    const action = async () => {
      lock.current = true; setBusy(true); setError("");
      try { await work(); onSaved(label + "สำเร็จแล้ว"); onClose(); }
      finally { lock.current = false; setBusy(false); }
    };
    if (confirm) confirmation.request({ title: "ยืนยัน" + label, description: formatDate(date) + " · " + formatCurrency(row.amount) + "\n" + label + "จะอัปเดตการคำนวณในรายงาน", successMessage: label + "สำเร็จแล้ว", action });
    else void action().catch(error => setError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"));
  }
  // Hidden (archived) accounts stay selectable only where this row already uses them.
  const accountOptions = sortAccounts(accounts).filter(a => !a.archivedAt || a.id === row.analysis?.accountId).map(a => ({ value: a.id, label: accountOptionLabel(a) }));
  // The refund amount is plain text now, so the 0.01 .. original amount range is checked here instead of by the input.
  const refundAmountValue = Number(refundAmount);
  const refundAmountError = direction === "expense" && refundAmount !== "" && !(refundAmountValue >= 0.01 && refundAmountValue <= row.amount) ? `ใส่ยอดตั้งแต่ 0.01 ถึง ${formatCurrency(row.amount)}` : undefined;
  const matchingTransfers = transfers.filter(t => !(direction === "expense" ? t.expenseId : t.incomeId) && Math.round(t.amount * 100) === Math.round(row.amount * 100) && Math.abs(Date.parse(t.date) - Date.parse(date)) <= 3 * 86400000);
  // The row's own account is fixed on its side; the other side must be a different account (same rule as TransferDialog).
  const fromOptions = ownAccount && direction === "income" ? accountOptions.filter(o => o.value !== ownAccount) : accountOptions;
  const toOptions = (ownAccount && direction === "expense" ? accountOptions.filter(o => o.value !== ownAccount) : accountOptions).filter(o => o.value !== from);
  const lackAccounts = !transfer && accountOptions.length < 2;
  function submitTransfer() {
    if (!transfer && (!from || !to)) return setError("เลือกบัญชีต้นทางและปลายทางก่อน");
    if (!transfer && from === to) return setError("บัญชีต้นทางและปลายทางต้องไม่ใช่บัญชีเดียวกัน");
    setError("");
    void run("เชื่อมเป็นเงินโอน", async () => {
      const expenseId = direction === "expense" ? row.id : null, incomeId = direction === "income" ? row.id : null;
      if (demo) { if (transfer) linkDemoTransferLeg(transfer, direction, row.id); else recordDemoTransferLink(from, to, row.amount, date, expenseId, incomeId); }
      else if (transfer) await linkTransferLeg(transfer, direction, row.id); else await recordAccountTransfer(from, to, row.amount, date, expenseId, incomeId);
    });
  }
  const content = <>
    {demo && <p className="text-sm text-text-secondary">โหมดตัวอย่าง: จัดหมวด และเชื่อมเงินโอน/เงินคืนได้ทันที (บันทึกชั่วคราวในเครื่องและรีเซ็ตเมื่อรีโหลดหน้า)</p>}
    {loading && <p role="status">กำลังโหลดบัญชีและรายการ…</p>}
    {error && <Alert tone="danger" title={error} />}
    <fieldset disabled={loading || busy} className="space-y-5">
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) ? <SegmentedControl label="เลือกสิ่งที่ต้องการจัดการ" fullWidth value={task} onChange={setTask} options={[["category", "หมวดหมู่"], ["transfer", "เงินโอน"], ["refund", "เงินคืน"]] as const} /> : null}
      {task === "category" && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("บันทึกหมวดวิเคราะห์", async () => { if (demo) saveDemoTransactionAnalysis(direction, row.id, category || null, account || null, null); else await saveTransactionAnalysis(direction, row.id, category || null, account || null, null); }, false); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <p id="tx-category-label" className="text-label-md">หมวดหมู่สำหรับรายงาน</p>
            <div role="group" aria-labelledby="tx-category-label" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(direction === "expense" ? CATEGORIES : INCOME_TYPES).map(c => {
                const selected = category === c;
                return <button key={c} type="button" aria-pressed={selected} onClick={() => setCategory(selected ? "" : c)} className={`wds-focus-ring flex min-h-11 items-center justify-between gap-2 rounded-container-md border px-3 py-2 text-left text-sm transition-colors ${selected ? "relative border-control-checked bg-gradient-to-br from-background-brand-subtle to-surface-card pr-7 font-medium text-text-primary" : "border-border-subtle bg-surface-card text-text-secondary hover:border-border-strong"}`}>
                  <span className="min-w-0 break-words">{c}</span>
                  {selected ? <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-control-checked text-control-checked-foreground"><CheckIcon size="inherit" strokeWidth={2.5} className="text-xs" aria-hidden="true" /></span> : null}
                  {!category && c === originalCategory ? <span className="shrink-0 rounded-full border border-dashed border-border-default bg-background-subtle px-2 text-caption text-text-secondary dark:border-disabled-border">เดิม</span> : null}
                </button>;
              })}
            </div>
            <p className="text-xs text-text-secondary">หมวดเดิม: {originalCategory} (ไม่เลือก = ใช้หมวดเดิม)</p>
          </div>
          {!ownAccount && row.analysis?.kind !== "transfer" ? <Field label="บัญชี" id="tx-account" hint="รายการนี้ยังไม่มีบัญชี เลือกได้ครั้งเดียว หลังจากนั้นผูกกับบัญชีนั้นและเปลี่ยนไม่ได้"><FieldSelect id="tx-account" className="w-full" value={account} onValueChange={setAccount} emptyLabel="ยังไม่ระบุ" options={accountOptions} /></Field> : null}
        </div>
        <DialogFooter className="pt-3"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกการเปลี่ยนแปลง"}</Button></DialogFooter>
      </form>}
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) && <>
        {task === "transfer" && matchingTransfers.length === 0 && accountOptions.length < 2 && <section className="border-t pt-4 dark:border-disabled-border"><h3 className="text-label-md">โอนระหว่างบัญชีของตัวเอง</h3>
          <div className="mt-3 space-y-3 rounded-container-sm border bg-background-subtle p-4 dark:border-disabled-border dark:bg-surface-card">
            <p className="text-sm">ต้องมีอย่างน้อย 2 บัญชีจึงจะเชื่อมเงินโอนระหว่างบัญชีได้ (ตอนนี้มี {accountOptions.length} บัญชี)</p>
            <Button variant="outline" render={<Link href="/wallet?view=manage" />}>ไปเพิ่มบัญชี</Button>
          </div>
          <DialogFooter className="mt-3 border-t pt-3 dark:border-disabled-border"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button></DialogFooter>
        </section>}
        {task === "transfer" && !(matchingTransfers.length === 0 && accountOptions.length < 2) && <section className="border-t pt-4 dark:border-disabled-border"><h3 className="text-label-md">โอนระหว่างบัญชีของตัวเอง</h3><form noValidate className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); submitTransfer(); }}>
          <p className="text-xs text-text-secondary">ไม่นับเป็นรายรับ–รายจ่าย และไม่เปลี่ยนเงินรวมทุกบัญชี เชื่อมทั้งขาออกและขาเข้าเข้ารายการโอนเดียวกัน</p>
          {matchingTransfers.length > 0 ? <Field label="เชื่อมกับรายการโอนที่มีอยู่" id="tx-transfer"><FieldSelect id="tx-transfer" className="w-full" value={transfer} onValueChange={setTransfer} emptyLabel="สร้างรายการโอนใหม่จากยอดนี้" options={matchingTransfers.map(t => ({ value: t.id, label: `${t.date} · ${accounts.find(a => a.id === t.fromAccountId)?.name} → ${accounts.find(a => a.id === t.toAccountId)?.name} · ${formatCurrency(t.amount)}` }))} /></Field> : null}
          {!transfer && <div className="grid gap-3 sm:grid-cols-2"><Field label={ownAccount && direction === "expense" ? "จากบัญชี (บัญชีของรายการนี้)" : "จากบัญชี"} id="tx-from"><FieldSelect id="tx-from" className="w-full" value={from} disabled={(!!ownAccount && direction === "expense") || lackAccounts} onValueChange={v => { setFrom(v); if (v === to) setTo(""); }} placeholder={lackAccounts ? "ยังไม่มีบัญชีอื่น" : "เลือกต้นทาง"} options={fromOptions} /></Field><Field label={ownAccount && direction === "income" ? "ไปบัญชี (บัญชีของรายการนี้)" : "ไปบัญชี"} id="tx-to"><FieldSelect id="tx-to" className="w-full" value={to} disabled={(!!ownAccount && direction === "income") || lackAccounts} onValueChange={setTo} placeholder={lackAccounts ? "ยังไม่มีบัญชีอื่น" : "เลือกปลายทาง"} options={toOptions} /></Field></div>}
          <DialogFooter className="border-t pt-3 dark:border-disabled-border"><div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:mr-auto"><Link href="/wallet?view=manage" className="text-xs text-text-brand underline">เพิ่มหรือดูบัญชีของฉัน</Link>{lackAccounts ? <span className="text-xs text-text-secondary">ต้องมีอย่างน้อย 2 บัญชีจึงจะเชื่อมเงินโอนได้</span> : null}</div><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={!transfer && (lackAccounts || !from || !to || from === to)}>เชื่อมเป็นเงินโอน</Button></DialogFooter>
        </form></section>}
        {task === "refund" && <section className="border-t pt-4 dark:border-disabled-border"><h3 className="text-label-md">{direction === "income" ? "เงินรับนี้คือเงินคืนจากรายจ่าย" : "เพิ่มเงินคืนจากรายจ่ายนี้"}</h3><form noValidate className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); if (direction === "income" && !expense) return setError("เลือกรายจ่ายต้นฉบับก่อน"); setError(""); void run("เชื่อมเงินคืน", async () => {
            const input = direction === "income" ? { incomeId: row.id } : { amount: Number(refundAmount), date: refundDate };
            const expenseId = direction === "income" ? expense : row.id;
            if (demo) recordDemoRefund(expenseId, input); else await recordRefund(expenseId, input);
          }); }}>
          <p className="text-xs text-text-secondary">เงินคืนลดรายจ่ายสุทธิในเดือนที่ได้รับคืน หากมีเงินรับอยู่แล้ว ให้เปิดจัดหมวดที่รายการรายรับนั้นเพื่อเชื่อมโดยไม่เพิ่มรายการซ้ำ</p>
          {direction === "income" ? <Field label="รายจ่ายต้นฉบับ" id="tx-expense"><FieldSelect id="tx-expense" className="w-full" value={expense} onValueChange={setExpense} placeholder="เลือกรายจ่าย" options={expenses.filter(e => e.status === "confirmed" && !isInternalTransfer(e) && e.expenseDate <= date && e.amount >= row.amount).map(e => ({ value: e.id, label: `${e.expenseDate} · ${e.merchantName || e.category} · ${formatCurrency(e.amount)}` }))} /></Field> : <div className="grid gap-3 sm:grid-cols-2"><Field label="ยอดที่ได้รับคืน" id="tx-refund-amount" required error={refundAmountError}><AmountInput value={refundAmount} onValueChange={({ value }) => setRefundAmount(value)} /></Field><Field label="วันที่ได้รับคืน" id="tx-refund-date"><DatePicker id="tx-refund-date" value={refundDate} onChange={setRefundDate} /></Field></div>}
          <DialogFooter className="border-t pt-3 dark:border-disabled-border"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={direction === "expense" && (!refundAmount.trim() || !!refundAmountError)}>{direction === "income" ? "เชื่อมเงินคืน" : "บันทึกเงินคืนที่ได้รับจริง"}</Button></DialogFooter>
        </form></section>}
      </>}
      {!normal && <form className="space-y-3 border-t pt-4 dark:border-disabled-border" onSubmit={e => { e.preventDefault(); void run("ยกเลิกการเชื่อมรายการ", async () => {
            if (demo) { if (row.analysis?.kind === "refund") clearDemoRefundLink(row.id); else removeDemoTransferLink(row.analysis!.transferId!); }
            else if (row.analysis?.kind === "refund") await clearRefundLink(row.id); else await removeAccountTransfer(row.analysis!.transferId!);
          }); }}><p className="text-sm">{row.analysis?.kind === "transfer" ? "รายการนี้เป็นเงินโอน การยกเลิกจะทำให้ทั้งขาเข้าและขาออกกลับมานับเป็นรายรับ–รายจ่ายตามเดิม" : "รายการนี้เป็นเงินคืน การยกเลิกจะทำให้เงินรับกลับมานับเป็นรายรับตามเดิม"}</p><DialogFooter className="border-t pt-3 dark:border-disabled-border"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>ยกเลิก</Button><Button type="submit">ยกเลิกการเชื่อมรายการ</Button></DialogFooter></form>}
    </fieldset>
</>;
  return <>{content}{confirmation.confirmation}</>;
}
