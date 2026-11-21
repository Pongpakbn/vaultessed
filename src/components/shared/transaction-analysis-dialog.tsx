"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/shared/date-picker";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import { getExpenses } from "@/lib/data/expenses";
import { clearRefundLink, getAccountTransfers, getFinancialAccounts, linkTransferLeg, recordAccountTransfer, recordRefund, removeAccountTransfer, saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";

export function TransactionAnalysisDialog({ row, direction, demo = false, onClose, onSaved }: { row: Expense | Income; direction: "expense" | "income"; demo?: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [transfers, setTransfers] = useState<AccountTransfer[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const confirmation = useConfirmedAction();
  const heading = useRef<HTMLHeadingElement>(null);
  const [category, setCategory] = useState(row.analysis?.category ?? "");
  const [account, setAccount] = useState(row.analysis?.accountId ?? "");
  const [treatment, setTreatment] = useState<TransactionAnalysis["balanceTreatment"]>(row.analysis?.balanceTreatment ?? "auto");
  const [touched, setTouched] = useState(false);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [transfer, setTransfer] = useState("");
  const [expense, setExpense] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundDate, setRefundDate] = useState(toBangkokISODate(new Date()));
  const [task, setTask] = useState<"category" | "transfer" | "refund">("category");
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
    if (lock.current || demo || loading) return;
    const action = async () => {
      lock.current = true; setBusy(true); setError("");
      try { await work(); onSaved(label + "สำเร็จแล้ว"); onClose(); }
      finally { lock.current = false; setBusy(false); }
    };
    if (confirm) confirmation.request({ title: "ยืนยัน" + label, description: formatDate(date) + " · " + formatCurrency(row.amount) + "\n" + label + "จะอัปเดตการคำนวณในรายงาน", successMessage: label + "สำเร็จแล้ว", action });
    else void action().catch(error => setError(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"));
  }
  const accountOptions = accounts.map(a => ({ value: a.id, label: a.name }));
  return <><Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent initialFocus={() => heading.current ?? true} className="max-h-[85dvh] overflow-y-auto sm:max-w-lg" showCloseButton={!busy}>
    <DialogHeader><DialogTitle ref={heading} tabIndex={-1}>จัดการรายการ</DialogTitle><DialogDescription>{formatDate(date)} · {formatCurrency(row.amount)} · เปลี่ยนหมวดหมู่ ระบุเงินโอน หรือเงินคืน</DialogDescription></DialogHeader>
    {demo && <p className="text-sm text-text-secondary">โหมดตัวอย่าง: การจัดหมวดและเชื่อมรายการใช้ได้เมื่อเข้าสู่ระบบและเชื่อมต่อฐานข้อมูล</p>}
    {loading && <p role="status">กำลังโหลดบัญชีและรายการ…</p>}
    {error && <p role="alert" className="text-sm text-feedback-danger-foreground">{error}</p>}
    <fieldset disabled={demo || loading || busy} className="space-y-5">
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) ? <div className="flex flex-wrap gap-2" role="group" aria-label="เลือกสิ่งที่ต้องการจัดการ">
        <Button type="button" variant={task === "category" ? "default" : "outline"} aria-pressed={task === "category"} onClick={() => setTask("category")}>เปลี่ยนหมวด</Button>
        <Button type="button" variant={task === "transfer" ? "default" : "outline"} aria-pressed={task === "transfer"} onClick={() => setTask("transfer")}>เงินโอน</Button>
        <Button type="button" variant={task === "refund" ? "default" : "outline"} aria-pressed={task === "refund"} onClick={() => setTask("refund")}>เงินคืน</Button>
      </div> : null}
      {task === "category" && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run("บันทึกหมวดวิเคราะห์", () => saveTransactionAnalysis(direction, row.id, category || null, account || null, touched ? treatment : null), false); }}>
        <div className="block"><label htmlFor="tx-category">หมวดหมู่สำหรับรายงาน</label><FieldSelect id="tx-category" className="mt-1 w-full" value={category} onValueChange={setCategory} emptyLabel="ใช้หมวดเดิม" options={(direction === "expense" ? CATEGORIES : INCOME_TYPES).map(c => ({ value: c, label: c }))} /></div>
        <details open={!!row.analysis?.accountId || (row.analysis?.balanceTreatment != null && row.analysis.balanceTreatment !== "auto")} className="space-y-3 rounded-container-sm border p-3"><summary className="cursor-pointer text-sm font-medium">บัญชีและการเทียบยอดเงินจริง</summary>
        <div className="block"><label htmlFor="tx-account">บัญชี</label><FieldSelect id="tx-account" className="mt-1 w-full" value={account} disabled={row.analysis?.kind === "transfer"} onValueChange={setAccount} emptyLabel="ยังไม่ระบุ" options={accountOptions} /></div>
        <div className="block"><label htmlFor="tx-treatment">เทียบกับยอดเงินจริงที่ตั้งล่าสุด</label><FieldSelect id="tx-treatment" className="mt-1 w-full" value={treatment} onValueChange={value => { setTreatment(value as TransactionAnalysis["balanceTreatment"]); setTouched(true); }} options={[{ value: "auto", label: "ใช้วันและเวลาที่เกิดรายการ" }, { value: "included", label: "รายการนี้รวมอยู่ในยอดที่ตั้งแล้ว" }, { value: "after", label: "รายการนี้เกิดหลังยอดที่ตั้ง" }]} /></div>
        <p className="text-xs text-text-secondary">การระบุจุดตัดใช้เฉพาะรายการวันเดียวกับยอดที่ตั้ง หากตั้งยอดใหม่ต้องตรวจอีกครั้ง</p>
        <Link href="/balance-review" className="block text-sm text-text-brand underline">ดูรายการที่ต้องตรวจเทียบยอดเงินจริง</Link>
        </details>
        <Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกการเปลี่ยนแปลง"}</Button>
      </form>}
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) && <>
        {task === "transfer" && <section className="border-t pt-4"><h3 className="font-medium">โอนระหว่างบัญชีของตัวเอง</h3><form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void run("เชื่อมเป็นเงินโอน", () => transfer ? linkTransferLeg(transfer, direction, row.id) : recordAccountTransfer(from, to, row.amount, date, direction === "expense" ? row.id : null, direction === "income" ? row.id : null)); }}>
          <p className="text-xs text-text-secondary">ไม่นับเป็นรายรับ–รายจ่าย และไม่เปลี่ยนเงินรวมทุกบัญชี เชื่อมทั้งขาออกและขาเข้าเข้ารายการโอนเดียวกัน</p>
          <div className="block"><label htmlFor="tx-transfer">รายการโอน</label><FieldSelect id="tx-transfer" className="mt-1 w-full" value={transfer} onValueChange={setTransfer} emptyLabel="สร้างรายการโอนจากยอดนี้" options={transfers.filter(t => !(direction === "expense" ? t.expenseId : t.incomeId) && Math.round(t.amount * 100) === Math.round(row.amount * 100) && Math.abs(Date.parse(t.date) - Date.parse(date)) <= 3 * 86400000).map(t => ({ value: t.id, label: `${t.date} · ${accounts.find(a => a.id === t.fromAccountId)?.name} → ${accounts.find(a => a.id === t.toAccountId)?.name} · ${formatCurrency(t.amount)}` }))} /></div>
          {!transfer && <><div className="block"><label htmlFor="tx-from">จากบัญชี</label><FieldSelect id="tx-from" required className="mt-1 w-full" value={from} onValueChange={setFrom} placeholder="เลือกต้นทาง" options={accountOptions} /></div><div className="block"><label htmlFor="tx-to">ไปบัญชี</label><FieldSelect id="tx-to" required className="mt-1 w-full" value={to} onValueChange={setTo} placeholder="เลือกปลายทาง" options={accountOptions} /></div></>}
          <Link href="/accounts" className="block text-xs text-text-brand underline">เพิ่มหรือดูบัญชีของฉัน</Link><Button type="submit" variant="outline">เชื่อมเป็นเงินโอน</Button>
        </form></section>}
        {task === "refund" && <section className="border-t pt-4"><h3 className="font-medium">{direction === "income" ? "เงินรับนี้คือเงินคืนจากรายจ่าย" : "เพิ่มเงินคืนจากรายจ่ายนี้"}</h3><form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void run("เชื่อมเงินคืน", () => direction === "income" ? recordRefund(expense, { incomeId: row.id }) : recordRefund(row.id, { amount: Number(refundAmount), date: refundDate })); }}>
          <p className="text-xs text-text-secondary">เงินคืนลดรายจ่ายสุทธิในเดือนที่ได้รับคืน หากมีเงินรับอยู่แล้ว ให้เปิดจัดหมวดที่รายการรายรับนั้นเพื่อเชื่อมโดยไม่เพิ่มรายการซ้ำ</p>
          {direction === "income" ? <div className="block"><label htmlFor="tx-expense">รายจ่ายต้นฉบับ</label><FieldSelect id="tx-expense" required className="mt-1 w-full" value={expense} onValueChange={setExpense} placeholder="เลือกรายจ่าย" options={expenses.filter(e => e.status === "confirmed" && !isInternalTransfer(e) && e.expenseDate <= date && e.amount >= row.amount).map(e => ({ value: e.id, label: `${e.expenseDate} · ${e.merchantName || e.category} · ${formatCurrency(e.amount)}` }))} /></div> : <><label className="block">ยอดที่ได้รับคืน<Input required type="number" min="0.01" max={row.amount} step="0.01" value={refundAmount} onChange={e => setRefundAmount(e.target.value)} /></label><label className="block">วันที่ได้รับคืน<DatePicker value={refundDate} onChange={setRefundDate} /></label></>}
          <Button type="submit" variant="outline">{direction === "income" ? "เชื่อมเงินคืน" : "บันทึกเงินคืนที่ได้รับจริง"}</Button>
        </form></section>}
      </>}
      {!normal && <form className="space-y-3 border-t pt-4" onSubmit={e => { e.preventDefault(); void run("ยกเลิกการเชื่อมรายการ", () => row.analysis?.kind === "refund" ? clearRefundLink(row.id) : removeAccountTransfer(row.analysis!.transferId!)); }}><p className="text-sm">{row.analysis?.kind === "transfer" ? "รายการนี้เป็นเงินโอน การยกเลิกจะทำให้ทั้งขาเข้าและขาออกกลับมานับเป็นรายรับ–รายจ่ายตามเดิม" : "รายการนี้เป็นเงินคืน การยกเลิกจะทำให้เงินรับกลับมานับเป็นรายรับตามเดิม"}</p><Button type="submit" variant="outline">ยกเลิกการเชื่อมรายการ</Button></form>}
    </fieldset>
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}
