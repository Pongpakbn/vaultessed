"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/shared/date-picker";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import { getExpenses } from "@/lib/data/expenses";
import { clearRefundLink, getAccountTransfers, getFinancialAccounts, linkTransferLeg, recordAccountTransfer, recordRefund, removeAccountTransfer, saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { toBangkokISODate } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";

const selectClass = "mt-1 w-full rounded-control-md border bg-background-canvas p-2 text-sm";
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
  const accountOptions = accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>);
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
        <label className="block">หมวดหมู่สำหรับรายงาน<select className={selectClass} value={category} onChange={e => setCategory(e.target.value)}><option value="">ใช้หมวดเดิม</option>{(direction === "expense" ? CATEGORIES : INCOME_TYPES).map(c => <option key={c}>{c}</option>)}</select></label>
        <details open={!!row.analysis?.accountId || (row.analysis?.balanceTreatment != null && row.analysis.balanceTreatment !== "auto")} className="space-y-3 rounded-container-sm border p-3"><summary className="cursor-pointer text-sm font-medium">บัญชีและการเทียบยอดเงินจริง</summary>
        <label className="block">บัญชี<select className={selectClass} value={account} disabled={row.analysis?.kind === "transfer"} onChange={e => setAccount(e.target.value)}><option value="">ยังไม่ระบุ</option>{accountOptions}</select></label>
        <label className="block">เทียบกับยอดเงินจริงที่ตั้งล่าสุด<select className={selectClass} value={treatment} onChange={e => { setTreatment(e.target.value as TransactionAnalysis["balanceTreatment"]); setTouched(true); }}><option value="auto">ใช้วันและเวลาที่เกิดรายการ</option><option value="included">รายการนี้รวมอยู่ในยอดที่ตั้งแล้ว</option><option value="after">รายการนี้เกิดหลังยอดที่ตั้ง</option></select></label>
        <p className="text-xs text-text-secondary">การระบุจุดตัดใช้เฉพาะรายการวันเดียวกับยอดที่ตั้ง หากตั้งยอดใหม่ต้องตรวจอีกครั้ง</p>
        <Link href="/balance-review" className="block text-sm text-text-brand underline">ดูรายการที่ต้องตรวจเทียบยอดเงินจริง</Link>
        </details>
        <Button type="submit">{busy ? "กำลังบันทึก…" : "บันทึกการเปลี่ยนแปลง"}</Button>
      </form>}
      {normal && !("status" in row && row.status !== "confirmed") && date <= toBangkokISODate(new Date()) && <>
        {task === "transfer" && <section className="border-t pt-4"><h3 className="font-medium">โอนระหว่างบัญชีของตัวเอง</h3><form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void run("เชื่อมเป็นเงินโอน", () => transfer ? linkTransferLeg(transfer, direction, row.id) : recordAccountTransfer(from, to, row.amount, date, direction === "expense" ? row.id : null, direction === "income" ? row.id : null)); }}>
          <p className="text-xs text-text-secondary">ไม่นับเป็นรายรับ–รายจ่าย และไม่เปลี่ยนเงินรวมทุกบัญชี เชื่อมทั้งขาออกและขาเข้าเข้ารายการโอนเดียวกัน</p>
          <label className="block">รายการโอน<select className={selectClass} value={transfer} onChange={e => setTransfer(e.target.value)}><option value="">สร้างรายการโอนจากยอดนี้</option>{transfers.filter(t => !(direction === "expense" ? t.expenseId : t.incomeId) && Math.round(t.amount * 100) === Math.round(row.amount * 100) && Math.abs(Date.parse(t.date) - Date.parse(date)) <= 3 * 86400000).map(t => <option key={t.id} value={t.id}>{t.date} · {accounts.find(a => a.id === t.fromAccountId)?.name} → {accounts.find(a => a.id === t.toAccountId)?.name} · {formatCurrency(t.amount)}</option>)}</select></label>
          {!transfer && <><label className="block">จากบัญชี<select required className={selectClass} value={from} onChange={e => setFrom(e.target.value)}><option value="">เลือกต้นทาง</option>{accountOptions}</select></label><label className="block">ไปบัญชี<select required className={selectClass} value={to} onChange={e => setTo(e.target.value)}><option value="">เลือกปลายทาง</option>{accountOptions}</select></label></>}
          <Link href="/accounts" className="block text-xs text-text-brand underline">เพิ่มหรือดูบัญชีของฉัน</Link><Button type="submit" variant="outline">เชื่อมเป็นเงินโอน</Button>
        </form></section>}
        {task === "refund" && <section className="border-t pt-4"><h3 className="font-medium">{direction === "income" ? "เงินรับนี้คือเงินคืนจากรายจ่าย" : "เพิ่มเงินคืนจากรายจ่ายนี้"}</h3><form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void run("เชื่อมเงินคืน", () => direction === "income" ? recordRefund(expense, { incomeId: row.id }) : recordRefund(row.id, { amount: Number(refundAmount), date: refundDate })); }}>
          <p className="text-xs text-text-secondary">เงินคืนลดรายจ่ายสุทธิในเดือนที่ได้รับคืน หากมีเงินรับอยู่แล้ว ให้เปิดจัดหมวดที่รายการรายรับนั้นเพื่อเชื่อมโดยไม่เพิ่มรายการซ้ำ</p>
          {direction === "income" ? <label className="block">รายจ่ายต้นฉบับ<select required className={selectClass} value={expense} onChange={e => setExpense(e.target.value)}><option value="">เลือกรายจ่าย</option>{expenses.filter(e => e.status === "confirmed" && !isInternalTransfer(e) && e.expenseDate <= date && e.amount >= row.amount).map(e => <option key={e.id} value={e.id}>{e.expenseDate} · {e.merchantName || e.category} · {formatCurrency(e.amount)}</option>)}</select></label> : <><label className="block">ยอดที่ได้รับคืน<Input required type="number" min="0.01" max={row.amount} step="0.01" value={refundAmount} onChange={e => setRefundAmount(e.target.value)} /></label><label className="block">วันที่ได้รับคืน<DatePicker value={refundDate} onChange={setRefundDate} /></label></>}
          <Button type="submit" variant="outline">{direction === "income" ? "เชื่อมเงินคืน" : "บันทึกเงินคืนที่ได้รับจริง"}</Button>
        </form></section>}
      </>}
      {!normal && <form className="space-y-3 border-t pt-4" onSubmit={e => { e.preventDefault(); void run("ยกเลิกการเชื่อมรายการ", () => row.analysis?.kind === "refund" ? clearRefundLink(row.id) : removeAccountTransfer(row.analysis!.transferId!)); }}><p className="text-sm">{row.analysis?.kind === "transfer" ? "รายการนี้เป็นเงินโอน การยกเลิกจะทำให้ทั้งขาเข้าและขาออกกลับมานับเป็นรายรับ–รายจ่ายตามเดิม" : "รายการนี้เป็นเงินคืน การยกเลิกจะทำให้เงินรับกลับมานับเป็นรายรับตามเดิม"}</p><Button type="submit" variant="outline">ยกเลิกการเชื่อมรายการ</Button></form>}
    </fieldset>
  </DialogContent></Dialog>{confirmation.confirmation}</>;
}
